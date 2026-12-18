import { transferPermission, transferPrompt } from '../../shared/transferPrompt'
import type { TicketTarget } from './Ticket'

type Lookup = { lookup: (target: TicketTarget) => string | undefined }
type Access = { dispatch: boolean; receive: boolean }

export function lookupTransfer(text: string, props: Lookup, access: Access, warn: (message: string) => void) {
  const intent = transferPrompt(text)
  if (!intent) return false
  const permission = transferPermission(intent)
  if (permission === 'dispatch' && !access.dispatch) warn('Only bakery dispatch staff can confirm this movement.')
  else if (permission === 'receive' && !access.receive) warn('Only outlet receiving staff can confirm this movement.')
  else {
    const error = props.lookup({ ...intent, history: intent.action === 'history', section: 'Transfers' })
    if (error) warn(error)
  }
  return true
}
