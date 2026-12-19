import { certificate } from '../../../shared/profile/certificate'
import type { Fields } from '../../../shared/profile'
import { useReader } from '../../materials/documents/useReader'

type Props = { legalName: string; original: Fields; apply: (values: Fields) => void; cancel: () => void }

function Preview({ values }: { values: Fields }) {
  return <div className="company-review">
    <h3>Check against the certificate</h3>
    <dl className="profile-summary">
      {Object.entries(values).map(([key, value]) => <div key={key}>
        <dt>{key === 'incorporationDate' ? 'Incorporation date' : key.toUpperCase()}</dt>
        <dd>{value}</dd>
      </div>)}
    </dl>
    <p>Review and correct these values in the company draft before confirming.</p>
  </div>
}

function FilePicker({ reader }: { reader: ReturnType<typeof useReader> }) {
  return <>
    <label>Incorporation certificate
      <input type="file" accept="application/pdf,image/png,image/jpeg" onChange={event => {
        void reader.read(event.target.files?.[0])
        event.target.value = ''
      }}/>
    </label>
    {(reader.filename || reader.progress) && <p role="status">{reader.filename} {reader.progress}</p>}
    {reader.error && <p role="alert">{reader.error}</p>}
  </>
}

export default function Certificate({ legalName, original, apply, cancel }: Props) {
  const reader = useReader()
  const result = reader.text ? certificate(reader.text, legalName, original) : undefined
  return <>
    <div className="settings-body">
      <h3>Read an incorporation certificate</h3>
      <p>Choose a PDF, PNG or JPEG up to 12 MB and 10 pages. The file stays on this device.</p>
      <FilePicker reader={reader}/>
      {result && ('error' in result ? <p role="alert">{result.error}</p> : <Preview values={result.values}/>)}
    </div>
    <footer className="settings-actions">
      <button type="button" className="secondary" onClick={cancel}>Cancel</button>
      {result && 'values' in result && <button type="button" className="primary" onClick={() => apply(result.values)}>
        Open company draft
      </button>}
    </footer>
  </>
}
