import { useEffect, useRef, useState } from 'react'
import type { Fields, ProfileRecord } from '../../../shared/profile'
import { documentKinds, needsImage, pngStart } from '../../../shared/profile/documents'
import { maskedAccount } from '../../../shared/profile/banks'
import { readAttachment } from './attachments'
import type { Field } from './fields'
import type { Editor } from './useReview'

export function relatedName({ section, values: v }: ProfileRecord) {
  if (section === 'directors') return v.name + ' · ' + v.from
  if (section === 'banks') return v.bank + ' · ' + maskedAccount(v.number)
  return (v.other || v.kind) + ' · ' + v.number
}

function eligible(kind: string, section: string) {
  if (kind === 'Payment QR') return section === 'banks'
  if (kind === 'Signature') return section === 'directors'
  return ['directors', 'banks', 'licences'].includes(section)
}

export function documentFields(records: ProfileRecord[], kind: string): Field[] {
  const options = records.filter(row => eligible(kind, row.section))
    .map<[string, string]>(row => [row.recordId, relatedName(row)])
  return [
    { key: 'kind', label: 'Document type', required: true, fixed: true, options: documentKinds.map(k => [k, k]) },
    { key: 'title', label: 'Document title', required: true },
    { key: 'relatedId', label: 'Related record', options, fixed: true, required: kind === 'Signature' || kind === 'Payment QR' },
    { key: 'from', label: 'Valid from', type: 'date' },
    { key: 'through', label: 'Valid through', type: 'date' },
  ]
}

export function AttachmentSummary({ values }: { values: Fields }) {
  return <div>
    <strong>{values.filename}</strong>
    {values.file.startsWith(pngStart) && <img src={values.file} className="profile-image" alt="Selected attachment"/>}
  </div>
}

type Props = { edit: Editor; reading: (loading: boolean) => void }

function useAttachment({ edit, reading }: Props) {
  const token = useRef(0)
  useEffect(() => () => { token.current++ }, [])
  return async (source?: File) => {
    if (!source) return
    const current = ++token.current
    const fields: Fields = { ...edit.values, file: '', filename: '' }
    edit.change(fields)
    reading(true)
    try {
      const result = await readAttachment(source, fields.kind)
      if (token.current === current) edit.change({ ...fields, ...result })
    } catch (error) {
      if (token.current === current) edit.report(error instanceof Error ? error.message : 'Could not read this file.')
    } finally { if (token.current === current) reading(false) }
  }
}

export function AttachmentField(props: Props) {
  const choose = useAttachment(props)
  const { values } = props.edit
  const [version, reset] = useState(0)
  const images = 'image/png,image/jpeg,image/webp'
  return <>
    <label>Company file *
      <input key={version} aria-label="Company file" type="file"
        accept={needsImage(values.kind) ? images : 'application/pdf,' + images}
        onChange={e => { void choose(e.target.files?.[0]); reset(n => n + 1) }}/>
    </label>
    {values.file && <AttachmentSummary values={values}/>}
  </>
}
