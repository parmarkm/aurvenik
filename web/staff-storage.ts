let username: string | undefined
let context: string | undefined

export function selectStaffStorage(user?: string, session?: string) {
  username = user
  context = session
}

export function staffContext() {
  return context
}

export function staffStorageKey(key: string) {
  return username ? 'staff.' + username + ':' + key : key
}
