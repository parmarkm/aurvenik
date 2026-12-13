import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { planCode, planNumber, requestedPlan } from '../shared/planCode'
import { PlanBarcode } from '../web/batches/PlanBarcode'

it.each([
  [1, 'P000001'], [42, 'P000042'], [999999, 'P999999'], [1000000, 'P1000000'], [2147483647, 'P2147483647'],
] as const)('prints and reads the same internal identifier for %i', (number, expected) => {
  expect(planCode(number)).toBe(expected)
  expect(planNumber(expected)).toBe(number)
  expect(planNumber(expected.toLowerCase())).toBe(number)
})

it.each([0, -1, .5, Number.NaN, Infinity, 2147483648])('rejects invalid plan number %s', number => {
  expect(() => planCode(number)).toThrow(RangeError)
})

it.each([
  '', 'P1', 'P00000', 'P000000', 'P0000001', 'p0000042', 'P2147483648', 'P10000000000',
  '000001', 'P-00001', 'P00001.0', 'P1e0002', '*P000001*', 'P０００００１', ' P000001', 'P000001\n',
])('refuses malformed or noncanonical scanner input %j', text => {
  expect(planNumber(text)).toBeUndefined()
})

function image(number: number) {
  return renderToStaticMarkup(createElement(PlanBarcode, { number }))
}

it('renders a self-contained, responsive and labelled internal plan ticket', () => {
  const svg = image(1)
  expect(svg).toContain('role="img"')
  expect(svg).toContain('aria-label="Batch plan barcode P000001"')
  expect(svg).toContain('>P000001</text>')
  expect(svg).toContain('width:68mm')
  expect(svg).toContain('max-width:100%')
  expect(svg).toEqual(image(1))
})

function readBars(svg: string) {
  return [...svg.matchAll(/<rect x="(\d+)"[^>]*width="(\d+)"/g)].map(match => ({
    x: Number(match[1]), width: Number(match[2]),
  }))
}

type Bars = ReturnType<typeof readBars>

// Read five black bars and the four intervening white spaces as a Code 39 bit mask.
function character(bars: Bars, narrow: number) {
  const widths: number[] = []
  for (const [index, bar] of bars.entries()) {
    const previous = bars[index - 1]
    if (previous) widths.push(bar.x - previous.x - previous.width)
    widths.push(bar.width)
  }
  for (const width of widths) expect([narrow, narrow * 3]).toContain(width)
  return widths.reduce((value, width) => (value << 1) | Number(width > narrow), 0)
}

it('encodes every allowed symbol with framing stars, narrow gaps and blank margins', () => {
  const svg = image(1234567890)
  const bars = readBars(svg)
  const width = Number(/viewBox="0 0 (\d+)/.exec(svg)?.[1])
  const narrow = Math.min(...bars.map(bar => bar.width))
  const last = bars.at(-1)!
  expect(bars[0].x).toBeGreaterThanOrEqual(narrow * 25)
  expect(width - last.x - last.width).toBe(bars[0].x)
  const symbols = []
  for (let i = 0; i < bars.length; i += 5) {
    if (i) expect(bars[i].x - bars[i - 1].x - bars[i - 1].width).toBe(narrow)
    symbols.push(character(bars.slice(i, i + 5), narrow))
  }
  expect(symbols).toEqual([
    0x094, 0x052, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064, 0x034, 0x094,
  ])
})

it.each([
  ['Print batch plan #0001', 1], ['Please show me the batch plan P000043.', 43],
  ['Open plan 2147483647', 2147483647], ['Reprint plan p000012', 12],
] as const)('opens only the number in %s', (text, number) => {
  expect(requestedPlan(text)).toBe(number)
})

it.each([
  'Show batch plan', 'Show batch plan #0', 'Print plan P0000000', 'View plan 2147483648', 'Print receipt #0001',
  'Reprint plan #123 and complete it', 'Print plan #4 and #5', 'Save plan 001', 'Print batch labels',
])('refuses an unclear or unsupported plan lookup %s', text => {
  expect(requestedPlan(text)).toBeUndefined()
})
