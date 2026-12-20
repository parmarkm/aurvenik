import { useLayoutEffect, useRef, useState } from 'react'
import type { PayableEntry } from '../../shared/payables'
import { Confirm } from './Confirm'
import { FieldsFor } from './FieldsFor'
import { Input } from './fields'
import { actions, type Action, type Guards, type Scope } from './navigation'
import { proposal, type Proposal } from './proposal'

type Props = Omit<Scope, 'open'> & {
  action: Action; guards: Guards; cancel: () => void; reload: () => void; saved: (entry: PayableEntry) => void
}

function useDraft({ action, book }: Props) {
  const [error, report] = useState('')
  const [review, approve] = useState<Proposal>()
  const anchor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { anchor.current?.scrollIntoView({ block: 'start' }) }, [review])
  function check(data: FormData) {
    try {
      report('')
      approve(proposal(book, action, data))
    } catch (cause) {
      report(cause instanceof Error ? cause.message : 'Check the proposed entry.')
    }
  }
  return { anchor, error, review, check, edit: () => approve(undefined) }
}

export function Editor(props: Props) {
  const { book, intent, action } = props
  const { anchor, error, review, check, edit } = useDraft(props)
  return <div ref={anchor}>
    <form hidden={!!review} className="workspace-card workspace-stack" onSubmit={event => {
      event.preventDefault()
      if (!review) check(new FormData(event.currentTarget))
    }}>
      <h2>{actions[action]}</h2>
      <FieldsFor book={book} intent={intent}/>
      <div className="workspace-fields">
        <Input label="Posting date" type="date" name="date" initial={intent.date ?? book.today}/>
        <Input label="Reason" name="reason" max={200}/>
      </div>
      {error && <p className="workspace-error" role="alert">{error}</p>}
      <div className="books-actions">
        <button className="secondary" type="button" onClick={props.cancel}>Cancel</button>
        <button className="primary" type="submit">Review changes</button>
      </div>
    </form>
    {review && <Confirm {...props} proposal={review} edit={edit}/>}
  </div>
}
