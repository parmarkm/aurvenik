import type { FastifyRequest } from 'fastify'
import { DirectoryError } from '../shared/directory'
import type { StaffIdentity } from '../shared/staff'

const authenticated = new WeakMap<FastifyRequest, StaffIdentity>()

export function identity(request: FastifyRequest) {
  const user = authenticated.get(request)
  if (!user) throw new DirectoryError('Sign in to continue.', 403)
  return user
}

export function staffActor(request: FastifyRequest) {
  return identity(request).username
}

export function staffRole(request: FastifyRequest) {
  return identity(request).role
}

export function remember(request: FastifyRequest, user: StaffIdentity) {
  authenticated.set(request, user)
}

export function signedIn(request: FastifyRequest) {
  return authenticated.get(request)
}
