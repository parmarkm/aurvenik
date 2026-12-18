import { expect, test, vi } from 'vitest'
import { lookupReceiving } from './lookupReceiving'

function setup() {
  const props = { showProducts: vi.fn(), purchase: { open: vi.fn(), busy: false, pending: undefined } }
  const warn = vi.fn()
  return { props, warn }
}

test.each(['Receive 2 kg of Wheat flour', 'Receive 20 units of Bread bag', 'Read invoice', 'Add ingredient Cocoa'])(
  'batch instructions keep %s in inventory management', text => {
    const { props, warn } = setup()
    expect(lookupReceiving(text, props, true, warn)).toBe(true)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('finished products only'))
    expect(lookupReceiving(text, { ...props, open: vi.fn() }, true, warn)).toBe(true)
    expect(warn).toHaveBeenLastCalledWith(expect.stringContaining('Use Inventory management'))
    expect(props.purchase.open).not.toHaveBeenCalled()
    expect(props.showProducts).not.toHaveBeenCalled()
  },
)

test('outlet navigation, resale and bakery deliveries have distinct targets', () => {
  const { props, warn } = setup()
  expect(lookupReceiving('Receive products', props, true, warn)).toBe(true)
  expect(props.showProducts).toHaveBeenCalledOnce()
  expect(props.purchase.open).not.toHaveBeenCalled()
  expect(lookupReceiving('Receive 7 units from batch 1', props, true, warn)).toBe(false)
  expect(lookupReceiving('Receive resale product', props, false, warn)).toBe(true)
  expect(warn).toHaveBeenCalledOnce()
  expect(props.purchase.open).not.toHaveBeenCalled()
  expect(lookupReceiving('Receive resale product', props, true, warn)).toBe(true)
  expect(props.purchase.open).toHaveBeenCalledExactlyOnceWith({})
})
