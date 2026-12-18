import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StaffContext } from '../web/StaffGate'

export function renderAsOwner(view: ReactElement) {
  const value = { required: true, user: { username: 'owner', role: 'admin' as const } }
  return renderToStaticMarkup(createElement(StaffContext.Provider, { value }, view))
}
