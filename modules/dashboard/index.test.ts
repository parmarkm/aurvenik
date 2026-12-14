import { describe, expect, test } from 'vitest'
import { dashboardPrompt } from './index'

describe('dashboard shortcuts', () => {
  test.each([
    ['Show dashboard', 'all'], ['Open production dashboard', 'all'],
    ['Show production status', 'production'], ['Show stock in transit', 'transit'],
    ['Show expiry alerts', 'expiry'], ['Show requests', 'requests'], ['Show batch waste', 'waste'],
  ])('%s selects the matching view', (text, filter) => {
    expect(dashboardPrompt(text)).toEqual({ filter })
  })
  test('search accepts a product or code and never performs a write', () => {
    expect(dashboardPrompt('Show stock overview for P000001')).toEqual({ filter: 'all', search: 'p000001' })
    expect(dashboardPrompt('Show requests for Bread')).toEqual({ filter: 'requests', search: 'bread' })
    expect(dashboardPrompt('Change stock to 1')).toBeUndefined()
    expect(dashboardPrompt('Show stock in transit and approve waste')).toBeUndefined()
  })
})
