import { useState } from 'react'
import type { CalendarInput, PlanningCalendar, PlanningPeriod } from '../../../shared/planning/calendar'
import type { PeriodRequest } from '../../../shared/planning/periodPrompt'
import { Modal } from '../../Modal'
import { newId } from '../../operation'
import { usePermission } from '../../StaffGate'
import { calendarChanges, preparePeriod } from './calendarDraft'
import { PeriodEditor } from './PeriodEditor'
import { PeriodList, PeriodReview } from './PeriodList'
import { useCalendarSave } from './useCalendarSave'
import './calendar.css'

type Props = PlanningCalendar & { refresh: () => void; close: () => void; request?: PeriodRequest }

function useCalendarDraft(props: Props) {
  const editable = usePermission('reviewStock')
  const posting = useCalendarSave(props.refresh, props.close)
  const [base] = useState<PlanningCalendar>(() => ({ revision: props.revision, periods: props.periods }))
  const [review, show] = useState<CalendarInput | undefined>(() => editable ? posting.pending : undefined)
  const [initial] = useState(() => preparePeriod(base.periods, editable && !review ? props.request : undefined))
  const [periods, stage] = useState(() => review?.periods ?? initial.periods)
  const [editor, open] = useState(initial.editor)
  const changes = calendarChanges(base.periods, periods)
  function update(next: PlanningPeriod[]) {
    open(undefined)
    stage(next)
  }
  return {
    editable, posting, periods, changes, review, update, editor, error: initial.error,
    edit: (current?: PlanningPeriod) => open({ current }), cancel: () => open(undefined),
    remove: (id: string) => stage(periods.filter(row => row.id !== id)),
    preview: () => show({ operationId: newId(), periods, revision: base.revision }),
    back: () => { posting.clear(); show(undefined) },
  }
}

type Draft = ReturnType<typeof useCalendarDraft>

function Confirm({ review, changes, posting, back, close }: Draft & { review: CalendarInput; close: () => void }) {
  const { busy, pending, error, save } = posting
  if (posting.conflict) return <>
    <p className="workspace-error" role="alert">{error}</p>
    <button className="secondary" onClick={close}>Done</button>
  </>
  return <>
    {pending ? <>
      <p className="workspace-status">Your last save is unconfirmed. Retry it to check the result, even after a refresh.</p>
      <p>You submitted {review.periods.length} {review.periods.length === 1 ? 'period' : 'periods'} for revision {review.revision}.</p>
    </> : <PeriodReview changes={changes}/>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    <div className="actions">
      <button className="secondary" disabled={busy} onClick={pending ? close : back}>{pending ? 'Retry later' : 'Back'}</button>
      <button className="primary" disabled={busy} onClick={() => void save(review)}>
        {busy ? 'Saving…' : pending ? 'Retry calendar save' : 'Save calendar'}
      </button>
    </div>
  </>
}

function List({ draft, close }: { draft: Draft; close: () => void }) {
  const { periods, editable, edit, remove, changes, preview } = draft
  return <>
    {draft.error && !changes.length && <p className="workspace-error" role="alert">{draft.error}</p>}
    <PeriodList periods={periods} editable={editable} edit={edit} remove={remove}/>
    {changes.length > 0 && <p className="workspace-status" role="status">{changes.length} unsaved {changes.length === 1 ? 'change' : 'changes'}</p>}
    <div className="actions">
      <button className="secondary" onClick={close}>{changes.length ? 'Discard' : 'Done'}</button>
      {editable && <button className="primary" disabled={!changes.length} onClick={preview}>Review calendar</button>}
    </div>
  </>
}

export function Calendar(props: Props) {
  const draft = useCalendarDraft(props)
  const { review, editor, posting, periods, update, cancel } = draft
  const title = review ? 'Review calendar' : editor ? editor.current?.id ? 'Edit period' : 'Add period' : 'Festivals and seasons'
  return <Modal title={title} close={posting.busy ? undefined : props.close}>
    <div className="workspace-stack planning-calendar">
      {review ? <Confirm {...draft} review={review} close={props.close}/>
        : editor ? <PeriodEditor periods={periods} current={editor.current} save={update} back={cancel}/>
          : <List draft={draft} close={props.close}/>}
    </div>
  </Modal>
}
