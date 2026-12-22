import { billingPolicy, type BillingContext } from '../billing'
import { CompanyError } from '../company'
import { activeThrough } from '../tax'
import type { PosDraft, PosEntry, PosPolicy, PosView } from './schema'

function eligible({ tax, today }: BillingContext) {
  return tax.rules.flatMap(row => {
    const rule = row.rule
    if (row.companyId !== tax.company?.id || rule.flow !== 'sale' || rule.activity === 'wholesale' ||
        rule.reverse || rule.treatment === 'non-gst' || rule.from > today) return []
    const through = activeThrough(tax, row)
    return through < today ? [] : [{ ...row, rule: { ...rule, through } }]
  })
}

export function counterView(ctx: BillingContext, last?: PosEntry): PosView {
  const { books, tax, today, outletId, menu, info } = ctx
  if (!books.company || books.company.id !== tax.company?.id || (last && last.companyId !== books.company.id)) {
    throw new CompanyError('Review the company before configuring POS billing.', 409)
  }
  return {
    companyId: books.company.id, revision: last?.revision ?? 0, today, outletId, menu, info,
    sites: tax.sites.filter(s => s.companyId === books.company?.id), rules: eligible(ctx),
    active: last?.policy ?? undefined,
  }
}

function key(name: string) {
  return name.normalize().trim().replace(/\s+/gu, ' ').toLowerCase()
}

export function rulesFor(view: PosView, siteId: string, productId: string) {
  const product = view.menu.products.find(row => row.active && row.id === productId)
  if (!product || (view.outletId && view.outletId !== siteId)) return []
  return view.rules.filter(({ rule }) => rule.siteId === siteId && key(rule.item) === key(product.name))
}

function registration(ctx: BillingContext, siteId: string) {
  const rows = ctx.tax.registrations.filter(row =>
    row.siteId === siteId && row.from <= ctx.today && row.through >= ctx.today)
  if (rows.length !== 1 || rows[0].status !== 'registered') {
    throw new CompanyError('Check the dated GST registration at the selling outlet.', 400)
  }
  return rows[0]
}

export function proposedPolicy(ctx: BillingContext, last: PosEntry | undefined, draft: PosDraft, actor: string): PosPolicy | null {
  const view = counterView(ctx, last)
  const { companyId, revision, config } = draft
  if (view.companyId !== companyId || view.revision !== revision) {
    throw new CompanyError('POS billing changed. Reload the current approval.', 409)
  }
  if (!config) {
    if (!view.active) throw new CompanyError('Automatic POS billing is already off.', 409)
    return null
  }
  if (!billingPolicy(ctx.entries)) throw new CompanyError('Set up billing accounts first.', 400)
  const site = registration(ctx, config.siteId)
  for (const item of config.items) {
    if (!rulesFor(view, config.siteId, item.productId).some(rule => rule.id === item.ruleId)) {
      throw new CompanyError('Choose a current sale rule for each selected item at this outlet.', 400)
    }
  }
  return {
    companyId, revision: revision + 1, actor, at: ctx.now, config, proof: '', info: view.info,
    legalName: ctx.tax.company!.legalName, gstin: site.gstin, registrationId: site.id,
  }
}
