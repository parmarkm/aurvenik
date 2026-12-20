import { commit, currentSources, floor, previousSources } from './source.mjs'
import { check } from './check.mjs'

function verify(hash, current) {
  const previous = previousSources(hash)
  const result = check(previous, current, { migrateTables: hash === floor })
  const { files, values, types, privateTables, errors } = result
  console.log(`${hash.slice(0, 10)} · ${files} files · ${values} values · ${types} types · ${privateTables} private tables`)
  if (errors.length) {
    console.error(errors.join('\n'))
    process.exitCode = 1
  }
}

try {
  const release = '7a492fdd9ac50b4e3a6791e517f0b96e899d5f8b'
  const base = process.env.AURVENIK_BASE_SHA
  const refs = [floor, release, ...process.argv.slice(2)]
  if (base && !/^0+$/.test(base)) refs.push(base)
  const revisions = new Set(refs.map(commit))
  const current = currentSources()
  for (const hash of revisions) verify(hash, current)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
