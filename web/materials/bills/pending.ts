import { billInputSchema, type BillInput } from '../../../shared/materialBills'
import { ApiError, saveMaterialBill } from '../../api'
import { staffStorageKey } from '../../staff-storage'

const key = 'aurvenik.material.bill.v1'

export function pendingPurchaseBill() {
  try {
    const entry = sessionStorage.getItem(staffStorageKey(key))
    if (entry) return billInputSchema.safeParse(JSON.parse(entry)).data
  } catch { return undefined }
}

export async function postPurchaseBill(input: BillInput) {
  const storage = staffStorageKey(key)
  const entry = JSON.stringify(input)
  sessionStorage.setItem(storage, entry)
  function clear() {
    if (sessionStorage.getItem(storage) === entry) sessionStorage.removeItem(storage)
  }
  try {
    const bill = await saveMaterialBill(input)
    clear()
    return bill
  } catch (error) {
    if (error instanceof ApiError && [400, 409].includes(error.status)) clear()
    throw error
  }
}
