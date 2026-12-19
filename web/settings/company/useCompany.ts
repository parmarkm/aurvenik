import { useCallback, useEffect, useState } from 'react'
import type { Company, CompanyInput } from '../../../shared/company'
import { ApiError, request } from '../../request'

type State = 'loading' | 'failed' | 'ready' | 'saving' | 'uncertain'

function useStoredRecord<T>(path: string) {
  const [record, set] = useState<T | null>(null)
  const [status, mark] = useState<State>('loading')
  const [message, report] = useState('')
  const reload = useCallback(async () => {
    mark('loading')
    try {
      set(await request<T | null>(path))
      mark('ready')
    } catch { mark('failed') }
  }, [path])
  useEffect(() => { void reload() }, [reload])

  return { record, set, status, mark, message, report, reload }
}

export function useCompanyRecord<T, I>(path: string) {
  const { record, set, status, mark, message, report, reload } = useStoredRecord<T>(path)
  async function save(input: I) {
    mark('saving')
    report('')
    try {
      set(await request<T>(path, input, 'PUT'))
      mark('ready')
    } catch (error) {
      if (error instanceof ApiError && error.status < 500) {
        report(error.message)
        if (error.status === 409) return reload()
        return mark('ready')
      }
      mark('uncertain')
    }
  }
  return { record, save, status, reload, message }
}

export function useCompany() {
  return useCompanyRecord<Company, CompanyInput>('/api/company')
}
