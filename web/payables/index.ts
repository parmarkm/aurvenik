import { lazy } from 'react'

export const Payables = lazy(() => import('./Payables').then(module => ({ default: module.Payables })))
