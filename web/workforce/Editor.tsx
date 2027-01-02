import { useState, type FormEvent } from 'react'
import type { WorkforceInput } from '../../shared/workforce'
import { Modal } from '../Modal'
import { EmployeeFields } from './EmployeeFields'
import { SiteFields } from './Sites'
import { Approval, type Controls } from './Approval'
import { reviewInput, type Editor as Initial } from './draft'

type Props = Controls & { initial: Initial; outletRequired?: boolean }

function useEditor({ book, initial, outletRequired }: Props) {
  const [change, set] = useState(initial.change)
  const [error, report] = useState('')
  const [input, review] = useState<WorkforceInput>()
  function submit(event: FormEvent) {
    event.preventDefault()
    if (outletRequired && change.kind === 'mapping' && !change.mapping.outletId) return report('Choose an outlet site.')
    try {
      review(reviewInput(book, { prior: initial.prior, change }))
    } catch (error) {
      report(error instanceof Error ? error.message : 'Check the details and try again.')
    }
  }
  function update(next: WorkforceInput['change']) {
    report('')
    set(next)
  }
  return { change, update, error, submit, input, back: () => review(undefined) }
}

export function Editor(props: Props) {
  const { initial, book, close } = props
  const { change, update, error, submit, input, back } = useEditor(props)
  if (input) return <Approval {...props} input={input} back={back} prior={initial.prior}/>
  const title = change.kind === 'mapping' ? 'Set up sites' : initial.prior ? 'Edit employee' : 'Add employee'
  return <Modal title={title} close={close}>
    <form className="workspace-stack people-editor" onSubmit={submit}>
      {change.kind === 'mapping' ?
        <SiteFields book={book} mapping={change.mapping} outletRequired={props.outletRequired}
          update={mapping => update({ kind: 'mapping', mapping })}/> :
        <EmployeeFields book={book} prior={initial.prior} person={change.employee}
          patch={values => update({ kind: 'employee', employee: { ...change.employee, ...values } })}/>}
      {error && <p role="alert" className="workspace-error">{error}</p>}
      <div className="actions">
        <button type="button" className="secondary" onClick={close}>Cancel</button>
        <button className="primary">Review {change.kind === 'mapping' ? 'sites' : 'employee'}</button>
      </div>
    </form>
  </Modal>
}
