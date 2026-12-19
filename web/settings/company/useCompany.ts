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

type RecordUpdate<T, R> = (previous: T | null, saved: R) => T

function useCompanyResource<T, I, R>(path: string, update: RecordUpdate<T, R>) {
  const { record, set, status, mark, message, report, reload } = useStoredRecord<T>(path)
  async function save(input: I) {
    mark('saving')
    report('')
    try {
      const saved = await request<R>(path, input, 'PUT')
      set(previous => update(previous, saved))
      mark('ready')
      return true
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

export function useCompanyRecord<T, I>(path: string) {
  return useCompanyResource<T, I, T>(path, (_, saved) => saved)
}

export function useCompanyList<T extends { id: string }, I>(path: string) {
  return useCompanyResource<T[], I, T>(path, (prior, saved) =>
    [...(prior ?? []).filter(row => row.id !== saved.id), saved])
}

export function useCompany() {
  return useCompanyRecord<Company, CompanyInput>('/api/company')
}
