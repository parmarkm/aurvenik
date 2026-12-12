import type { SaleLine } from '../shared/contracts'

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0,
})

export const money = (paise: number) => currency.format(paise / 100)
export const sum = (lines: SaleLine[]) =>
  lines.reduce((total, line) => total + line.quantity * line.price, 0)
export const receiptNumber = (n: number) => '#' + String(n).padStart(4, '0')
export const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', {
  hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
})
