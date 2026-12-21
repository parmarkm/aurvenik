import { lazy } from 'react'

export const Billing = lazy(() => import('./Billing').then(module => ({ default: module.Billing })))
