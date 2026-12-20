import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { StaffIdentity } from '../../../shared/staff'
import { StudioError, type ReferenceCard, type StudioChange, type StudioPreview } from '../../../shared/studio'
import { readMaterialCatalog } from '../materialCatalog'
import { parseReference, type ParsedReference } from '../reference'
import { project, type State } from './book'
import { compare } from './comparison'
import { history } from './rows'
import { authorize, denied, digest, readOnly, type Clock, type Reader, type Writer } from './scope'
import { storeSource } from './sources'

type Import = Extract<StudioChange, { action: 'commitReference' }>
type Pending = {
  siteId: string; actor: string; parsed: ParsedReference; preview: StudioPreview
  catalog: string; timer: NodeJS.Timeout
}
const lifetime = 15 * 60 * 1000

async function ingredientCatalog(tx: Reader) {
  const items = (await readMaterialCatalog(tx)).filter(item => item.kind === 'ingredient')
  return { revision: digest(JSON.stringify(items)), codes: new Set(items.map(item => item.code)) }
}

async function checkMappings(tx: Reader, item: Pending, { mappings }: Import) {
  const { codes, revision } = await ingredientCatalog(tx)
  if (revision !== item.catalog) throw new StudioError('Material catalogue changed. Check the upload again.', 409)
  const refs = new Set(item.parsed.materials.map(row => row.ref))
  for (const [ref, code] of Object.entries(mappings)) {
    if (!refs.has(ref) || !codes.has(code)) throw new StudioError('Choose a current ingredient for each matched label.', 400)
  }
}

function selection(item: Pending, input: Import, revision: number) {
  const { preview } = item
  if (input.digest !== preview.digest || preview.revision !== revision) {
    throw new StudioError('The upload or destination changed. Check the file again.', 409)
  }
  const requested = new Set(input.skus)
  const selected = preview.variants.filter(row => requested.has(row.sku))
  if (!selected.length || selected.length !== input.skus.length) throw new StudioError('Select each valid SKU once.', 400)
  if (selected.some(row => row.status === 'conflict')) throw new StudioError('Resolve the selected SKU conflicts first.', 409)
  return selected.map(row => row.sku)
}

function reused(cards: ReferenceCard[], next: ReferenceCard) {
  return cards.find(card => card.digest === next.digest && next.skus.every(sku => card.skus.includes(sku)) &&
    isDeepStrictEqual(card.mappings, next.mappings))
}

export class Previews {
  private readonly pending = new Map<string, Pending>()

  constructor(private readonly db: PgliteDatabase, private readonly clock: Clock) {}

  private forget(token: string) {
    clearTimeout(this.pending.get(token)?.timer)
    this.pending.delete(token)
  }

  async cancel(token: string, user: StaffIdentity) {
    const item = this.pending.get(token)
    if (!item) return
    if (item.actor !== user.username) denied()
    await this.db.transaction(tx => authorize(tx, user, item.siteId), readOnly)
    this.forget(token)
  }

  async preview(file: Buffer, siteId: string, user: StaffIdentity) {
    await this.db.transaction(tx => authorize(tx, user, siteId), readOnly)
    const parsed = await parseReference(file).catch(error => {
      if (error instanceof Error && 'statusCode' in error && error.statusCode === 400) {
        throw new StudioError(error.message, 400)
      }
      throw error
    })
    const { digest, counts, master, scope, materials } = parsed
    const token = randomUUID()
    const { catalog, revision, variants } = await this.db.transaction(async tx => {
      await authorize(tx, user, siteId)
      const state = project((await history(tx, siteId)).map(row => row.effect))
      return { catalog: (await ingredientCatalog(tx)).revision, revision: state.revision,
        variants: await compare(tx, siteId, parsed, state) }
    }, readOnly)
    const expiresAt = new Date(this.clock().getTime() + lifetime).toISOString()
    const preview = { token, digest, counts, master, scope, materials, revision, variants, expiresAt }
    const actor = user.username
    const previous = [...this.pending.values()].filter(item => item.actor === actor)
    for (const item of previous.slice(0, -1)) this.forget(item.preview.token)
    const timer = setTimeout(() => this.forget(token), lifetime).unref()
    this.pending.set(token, { siteId, actor, parsed, preview, catalog, timer })
    return structuredClone(preview)
  }

  async commit(tx: Writer, siteId: string, actor: string, id: string, state: State, input: Import, at: string) {
    const item = this.pending.get(input.token)
    if (!item || item.preview.expiresAt <= at) {
      this.forget(input.token)
      throw new StudioError('Preview expired or cancelled. Choose the file again.', 410)
    }
    if (item.siteId !== siteId || item.actor !== actor) denied()
    const skus = selection(item, input, state.revision)
    await checkMappings(tx, item, input)
    const { digest, scope, master, revision, packageId } = item.parsed
    const reference = { id, actor, at, digest, scope, master, revision, packageId, skus, mappings: input.mappings }
    const prior = reused(state.references, reference)
    if (prior) return { id: prior.id }
    await storeSource(tx, siteId, item.parsed, skus)
    return { id, reference }
  }

  completed(change: StudioChange) {
    if (change.action === 'commitReference') this.forget(change.token)
  }
}
