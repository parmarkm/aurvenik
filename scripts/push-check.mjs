import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const zero = /^0+$/
const oid = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/

// Git sends one line per ref, with the exact remote commit on the right.
export function pushBases(input, head) {
  const bases = new Set()
  for (const line of input.split(/\r?\n/).filter(Boolean)) {
    const [, local, destination, remote] = line.split(/\s+/)
    if (!destination || !oid.test(local) || !oid.test(remote)) throw new Error('Invalid pre-push input.')
    if (!destination.startsWith('refs/heads/') || zero.test(local)) continue
    if (local !== head) throw new Error('Check out the commit you are pushing before verifying it.')
    bases.add(zero.test(remote) ? '' : remote)
  }
  if (bases.size > 1) bases.delete('')
  return [...bases]
}

export function verifyPush(input, currentHead, dirty, run) {
  const head = currentHead()
  const bases = pushBases(input, head)
  if (!bases.length) return
  if (dirty()) throw new Error('Use a clean checkout so the checks match the outgoing commit.')
  for (const base of bases) run(base)
  if (dirty() || currentHead() !== head) throw new Error('Checkout changed during verification. Check again.')
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function drift(base) {
  execFileSync('pnpm', ['check:drift'], {
    env: { ...process.env, AURVENIK_BASE_SHA: base }, stdio: ['ignore', 'inherit', 'inherit'],
    shell: process.platform === 'win32',
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    verifyPush(readFileSync(0, 'utf8'), () => git('rev-parse', 'HEAD'),
      () => git('status', '--porcelain', '--untracked-files=normal'), drift)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
