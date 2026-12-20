import type { Outlook } from '../../../shared/planning/forecast'
import type { AlertRequest } from '../../../shared/planning/prompt'
import type { MaterialBook } from '../../api'
import { selected } from '../bills/billDraft'
import type { Location } from '../useMaterialLocation'

export function due(rows: Outlook[]) {
  return rows.filter(({ plan }) => plan.urgent && plan.quantity > 0 && !plan.split)
}

export function deliveryGroups(rows: Outlook[], today: string) {
  const groups = new Map<string, Outlook[]>()
  for (const row of rows) {
    const date = row.plan.receiveBy ?? today
    const group = groups.get(date) ?? []
    group.push(row)
    groups.set(date, group)
  }
  return groups
}

// An indent has one needed-by date. Never pull a short-lived delivery forward to a different day.
export function draftIndent(rows: Outlook[], today: string, nav: Location) {
  if (!rows.length) return nav.notify('No suggested purchases are due. Check outstanding orders and stock alerts.')
  if (rows.length > 100) return nav.notify('More than 100 materials are due. Draft smaller indents from individual alerts.')
  const dates = deliveryGroups(rows, today)
  if (dates.size > 1) return nav.notify('These materials need different delivery dates. Choose a delivery date to draft one group at a time.')
  const lines = rows.map(({ code, plan }) => ({ code, quantity: plan.quantity }))
  const notes = 'Stock forecast · ' + today + ' · Check quantities and open orders before buying.'
  nav.purchasing({ request: { action: 'indent', lines, neededBy: rows[0].plan.receiveBy ?? today, notes } })
}

export function routeAlert(request: AlertRequest, book: MaterialBook, nav: Location) {
  if (!book.forecast) return nav.notify('Refresh inventory to load the stock forecast.')
  if (request.calendar && !book.calendar) return nav.notify('Refresh inventory to load the planning calendar.')
  if (request.indent) {
    nav.alerts(request)
    const { today, rows } = book.forecast
    const ready = due(rows)
    if (!request.deliveryDate) return draftIndent(ready, today, nav)
    const group = deliveryGroups(ready, today).get(request.deliveryDate)
    if (!group) return nav.notify('No suggested purchases are due for this delivery date.')
    return draftIndent(group, today, nav)
  }
  if (!request.item) return nav.alerts(request)
  const item = selected(book.items, request.item)
  if (!item) return nav.notify('Enter the exact material name or code to check its forecast.')
  nav.alerts({ ...request, item: item.code })
}
