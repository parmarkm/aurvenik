import { randomBytes, scryptSync } from 'node:crypto'
import { staffRoles } from '../modules/staff/index.ts'

const [username, role] = process.argv.slice(2)
if (!/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(username ?? '') || username === 'local-demo' || !staffRoles.includes(role)) {
  console.error('Usage: node scripts/staff-account.mjs USERNAME ROLE < password input')
  process.exit(1)
}
if (process.stdin.isTTY) {
  console.error('Pipe the password to this command to keep it out of the argument list.')
  process.exit(1)
}
let password = ''
process.stdin.setEncoding('utf8')
for await (const chunk of process.stdin) {
  password += chunk
  if (password.length > 257) process.exit(1)
}
password = password.replace(/\r?\n$/, '')
if (password.length < 12 || password.length > 256) {
  console.error('Use a password of 12 to 256 characters.')
  process.exit(1)
}
const salt = randomBytes(16)
const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
console.log(JSON.stringify({ username, role, verifier }))
