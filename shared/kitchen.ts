import type { Held } from './holds'

export type KitchenTicket = {
  number: number
  label: string
  service: Held['service']
  createdAt: string
  lines: { name: string; quantity: number }[]
}
