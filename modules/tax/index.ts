export type TaxComponents = { cgst: number; sgst: number; utgst: number; igst: number; cess: number }
export type Levy = 'sgst' | 'utgst' | 'igst'
export type Amounts = { base: number; tax: TaxComponents; supplier: number; recipient: number }
export type Totals = Amounts & { rounding: number; payable: number }

type Line = {
  amount: number
  discount: number
  inclusive: boolean
  gstBps: number
  cessBps: number
  reverse: boolean
  levy: Levy
}

function integer(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Use non-negative whole paise and basis points.')
  return BigInt(value)
}

function paise(value: bigint) {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount exceeds the supported range.')
  return Number(value)
}

function sum(values: number[]) {
  return paise(values.reduce((total, value) => total + integer(value), 0n))
}

function halfUp(numerator: bigint, divisor: bigint) {
  return (numerator + divisor / 2n) / divisor
}

function components(levy: Levy, gst: bigint, cess: bigint): TaxComponents {
  const local = levy === 'igst' ? 0n : gst / 2n
  return {
    cgst: levy === 'igst' ? 0 : paise(gst - local),
    sgst: levy === 'sgst' ? paise(local) : 0,
    utgst: levy === 'utgst' ? paise(local) : 0,
    igst: levy === 'igst' ? paise(gst) : 0,
    cess: paise(cess),
  }
}

// Round the combined line levy once. Allocate the rounded amount by rate
// share, leaving any residual after GST to cess. A local odd paisa goes to CGST.
function calculate(net: bigint, line: Line) {
  const rate = integer(line.gstBps)
  const combined = rate + integer(line.cessBps)
  const divisor = line.inclusive ? 10_000n + combined : 10_000n
  const total = halfUp(net * combined, divisor)
  const gst = combined ? halfUp(total * rate, combined) : 0n
  return { total, tax: components(line.levy, gst, total - gst) }
}

function discounted(line: Line) {
  if (!line || typeof line.inclusive !== 'boolean' || typeof line.reverse !== 'boolean' ||
      !['sgst', 'utgst', 'igst'].includes(line.levy)) throw new RangeError('Specify the levy, charge and price basis.')
  if (line.inclusive && line.reverse) throw new RangeError('Enter reverse charge on an exclusive value.')
  const net = integer(line.amount) - integer(line.discount)
  if (!line.amount || net < 0n) throw new RangeError('Check the line value and discount.')
  return net
}

// Amount is the extended line price before its discount. Only forward tax
// increases the amount due to the supplier.
export function lineAmounts(input: Line): Amounts {
  const net = discounted(input)
  const { total, tax } = calculate(net, input)
  const base = input.inclusive ? net - total : net
  return {
    base: paise(base), tax,
    supplier: paise(input.reverse ? base : base + total),
    recipient: input.reverse ? paise(total) : 0,
  }
}

export function taxSum(components: TaxComponents): number {
  if (!components) throw new RangeError('Specify the tax components.')
  const { cgst, sgst, utgst, igst, cess } = components
  return sum([cgst, sgst, utgst, igst, cess])
}

function checkLine(row: Amounts) {
  if (!row) throw new RangeError('Specify each line.')
  const tax = taxSum(row.tax)
  const expected = row.recipient ? row.base : sum([row.base, tax])
  if (row.supplier !== expected || (row.recipient !== 0 && row.recipient !== tax)) {
    throw new RangeError('The supplier and recipient amounts do not reconcile with the line tax.')
  }
}

export function documentTotals(rows: Amounts[], roundRupee: boolean): Totals {
  if (!Array.isArray(rows) || !rows.length || typeof roundRupee !== 'boolean') {
    throw new RangeError('Enter at least one line and a rounding choice.')
  }
  for (const row of rows) checkLine(row)
  const component = (key: keyof TaxComponents) => sum(rows.map(row => row.tax[key]))
  const tax = {
    cgst: component('cgst'), sgst: component('sgst'), utgst: component('utgst'),
    igst: component('igst'), cess: component('cess'),
  }
  taxSum(tax)
  const supplier = sum(rows.map(row => row.supplier))
  const payable = roundRupee ? paise(halfUp(BigInt(supplier), 100n) * 100n) : supplier
  return {
    base: sum(rows.map(row => row.base)), tax, supplier, recipient: sum(rows.map(row => row.recipient)),
    rounding: payable - supplier, payable,
  }
}
