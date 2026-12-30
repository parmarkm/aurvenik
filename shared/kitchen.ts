import type { Held } from './holds'

export type KitchenTicket = {
  number: number
  label: string
  service: Held['service']
  createdAt: string
  lines: { name: string; quantity: number }[]
  amendments?: KitchenAmendment[]
}

export type KitchenAmendment = {
  operationId: string
  revision: number
  createdAt: string
  name: string
  before: number
  quantity: number
  lines: KitchenTicket['lines']
}
