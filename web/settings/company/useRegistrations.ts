import { useEffect, useState } from 'react'
import type { Site } from '../../../shared/site'
import {
  registrationInputSchema, registrationMatchesState, registrationOverlaps, type Registration, type RegistrationInput,
} from '../../../shared/registration'
import type { RegistrationDraft } from '../../../shared/registrationPrompt'
import { useCompanyList } from './useCompany'
import { newId } from '../../operation'

function validate(sites: Site[], rows: Registration[], draft: RegistrationDraft | undefined, id: string) {
  if (!draft) return {}
  const { code, ...fields } = draft
  const site = sites.find(item => item.code === code)
  if (!site || !fields.status || !fields.from || !fields.through) return {}
  const parsed = registrationInputSchema.safeParse({ ...fields, siteId: site.id, id })
  if (!parsed.success) return { error: parsed.error.issues[0].message }
  if (!registrationMatchesState(parsed.data, site.stateCode)) {
    return { error: 'Check the GSTIN against the selected state or union territory.' }
  }
  if (registrationOverlaps(rows, parsed.data)) return { error: 'These dates overlap an existing period for this site.' }
  return { input: parsed.data }
}

export function useRegistrations(sites: Site[], proposal?: RegistrationDraft) {
  const state = useCompanyList<Registration, RegistrationInput>('/api/company/registrations')
  const [draft, set] = useState<RegistrationDraft>()
  const [review, select] = useState<RegistrationInput>()
  const [id, identify] = useState(newId)
  const change = (next?: RegistrationDraft) => { select(undefined); set(next) }
  const locked = state.status === 'saving' || state.status === 'uncertain'
  useEffect(() => { if (proposal && !locked) change(proposal) }, [proposal])
  const { input, error } = validate(sites, state.record ?? [], draft, id)
  async function submit() {
    if (!review) return select(input)
    if (await state.save(review)) {
      change()
      identify(newId())
    }
  }
  return { ...state, draft, change, review, input, error, submit, locked }
}
