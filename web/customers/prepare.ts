import { customerSchema, type Customer } from '../../shared/customers'
import { newId } from '../operation'

function text(data: FormData, name: string) {
  return String(data.get(name) ?? '').trim()
}

function optional(data: FormData, name: string) {
  const value = text(data, name)
  return value ? { [name]: value } : {}
}

function billing(data: FormData) {
  if (!data.has('business')) return {}
  return { business: {
    name: text(data, 'businessName'), address: text(data, 'address'),
    state: text(data, 'state'), pin: text(data, 'pin'), ...optional(data, 'gstin'),
  } }
}

function fields(data: FormData) {
  return {
    name: text(data, 'name'), phone: text(data, 'phone'), ...optional(data, 'email'),
    ...optional(data, 'birthday'), ...optional(data, 'anniversary'), ...billing(data),
  }
}

export function prepare(data: FormData, customer: Customer | null, permissions: boolean) {
  const profile = permissions && customer ? customer.profile : fields(data)
  return customerSchema.safeParse({
    operationId: newId(), consent: data.has('consent'),
    id: customer?.id ?? newId(), revision: customer?.revision ?? 0,
    profile: { ...profile, contact: data.has('contact'), campaign: data.has('campaign') },
  })
}
