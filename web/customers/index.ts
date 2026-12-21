import { lazy } from 'react'

export type { SelectedCustomer } from './types'

export const CustomersModal = lazy(() => import('./CustomersModal'))
