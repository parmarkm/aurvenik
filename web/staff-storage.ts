let username: string | undefined

export function selectStaffStorage(user?: string) {
  username = user
}

export function staffStorageKey(key: string) {
  return username ? 'staff.' + username + ':' + key : key
}
