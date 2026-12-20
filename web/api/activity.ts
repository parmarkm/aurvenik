import type { ActivityPage, ActivityQuery } from '../../shared/activity'
import { request } from '../request'

export function getActivity({ search, before }: ActivityQuery) {
  const params = new URLSearchParams({ search })
  if (before) params.set('before', String(before))
  return request<ActivityPage>('/api/activity?' + params)
}
