import { AsyncLocalStorage } from 'node:async_hooks'

const actor = new AsyncLocalStorage<string>()

export function asOperator(username: string, next: () => void) {
  actor.run(username, next)
}

export function currentOperator() {
  return actor.getStore()
}
