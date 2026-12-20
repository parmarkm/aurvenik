import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export const floor = '6504a925f6c8ce0b7d0a2ddef6f48d194ad661f4'
const roots = ['modules', 'shared', 'server', 'web']

const support = ['package.json']

export function production(path) {
  return roots.includes(path.split('/')[0]) && /\.[cm]?tsx?$/.test(path) && !/\.(test|spec)\.[cm]?tsx?$/.test(path)
}

export function currentSources() {
  const result = new Map()
  for (const root of roots) {
    for (const file of readdirSync(root, { recursive: true })) {
      const path = join(root, file).replaceAll('\\', '/')
      if (/\.[cm]?jsx?$/.test(path)) throw new Error('Use a typed module for ' + path)
      if (production(path)) result.set(path, readFileSync(path, 'utf8'))
    }
  }
  for (const path of support) {
    if (existsSync(path)) result.set(path, readFileSync(path, 'utf8'))
  }
  return result
}

function git(args, input) {
  return execFileSync('git', args, { input, maxBuffer: 128 * 1024 * 1024, stdio: 'pipe' })
}

export function commit(ref) {
  try {
    return git(['rev-parse', '--verify', '--end-of-options', ref + '^{commit}']).toString().trim()
  } catch {
    throw new Error(`Missing compatibility revision ${ref}. Fetch full Git history before checking.`)
  }
}

function exportedSources(hash) {
  const files = git(['ls-tree', '-rz', hash, '--', ...roots, ...support]).toString().split('\0')
  return files.filter(Boolean).map(line => {
    const [metadata, path] = line.split('\t')
    return { id: metadata.split(' ')[2], path }
  }).filter(({ path }) => {
    // Only the original P02 tree included this Vitest helper under server/store.
    if (hash === floor && path === 'server/store/cartFixture.ts') return false
    return production(path) || support.includes(path)
  })
}

// Read blobs without checking out a revision or executing code from the reference tree.
export function previousSources(hash) {
  const files = exportedSources(hash)
  if (!files.length) throw new Error(`No production sources at ${hash}`)
  const batch = git(['cat-file', '--batch'], files.map(file => file.id).join('\n') + '\n')
  let offset = 0
  const result = new Map()
  for (const { id, path } of files) {
    const end = batch.indexOf(10, offset)
    const [sha, kind, size] = batch.toString('ascii', offset, end).split(' ')
    if (sha !== id || kind !== 'blob') throw new Error(`Cannot read ${path} at ${hash}`)
    result.set(path, batch.toString('utf8', end + 1, end + 1 + Number(size)))
    offset = end + 2 + Number(size)
  }
  return result
}
