import { useCallback, useEffect, useState } from 'react'
import type { Company, CompanyInput } from '../../../shared/company'
import { ApiError, request } from '../../request'

const path = '/api/company'
type State = 'loading' | 'failed' | 'ready' | 'saving' | 'uncertain'

function useStoredCompany() {
  const [company, set] = useState<Company | null>(null)
  const [status, mark] = useState<State>('loading')
  const [message, report] = useState('')
  const reload = useCallback(async () => {
    mark('loading')
    try {
      set(await request<Company | null>(path))
      mark('ready')
    } catch { mark('failed') }
  }, [])
  useEffect(() => { void reload() }, [reload])

  return { company, set, status, mark, message, report, reload }
}

export function useCompany() {
  const { company, set, status, mark, message, report, reload } = useStoredCompany()
  async function save(input: CompanyInput) {
    mark('saving')
    report('')
    try {
      set(await request<Company>(path, input, 'PUT'))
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
  return { company, save, status, reload, message }
}
