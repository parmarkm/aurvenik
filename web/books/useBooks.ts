import { useEffect, useState } from 'react'
import { bookInputSchema, validateChange, type BookInput, type Books } from '../../shared/books'
import { bookPrompt, type BookIntent } from '../../shared/books/prompt'
import { newId } from '../operation'
import { usePromptRoute } from '../PromptRoute'
import { ApiError, request } from '../request'

const endpoint = '/api/company/books'
export type Guards = { mark: (dirty: boolean) => void; block: (busy: boolean) => void }
type Status = 'editing' | 'saving' | 'uncertain' | 'stale'

function useData() {
  const [books, show] = useState<Books>()
  const [error, fail] = useState(false)
  const [notice, notify] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let live = true
    request<Books>(endpoint).then(data => { if (live) show(data) }).catch(() => { if (live) fail(true) })
    return () => { live = false }
  }, [version])
  function reload(message = '') {
    notify(message)
    show(undefined)
    fail(false)
    refresh(v => v + 1)
  }
  return { books, error, notice, reload, notify }
}

function useConfirmation(guards: Guards, saved: (revision: number) => void) {
  const state = useApprovalState()
  const { review, status, set, report, approve } = state
  async function confirm() {
    if (!review || status === 'saving') return
    guards.block(true)
    set('saving')
    try {
      const row = await request<BookInput>(endpoint, review, 'PUT')
      guards.block(false)
      saved(row.revision)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status >= 500) return set('uncertain')
      guards.block(false)
      report(error.message)
      approve(undefined)
      set(error.status === 409 ? 'stale' : 'editing')
    }
  }
  return { ...state, confirm }
}

function useApprovalState() {
  const [review, approve] = useState<BookInput>()
  const [status, set] = useState<Status>('editing')
  const [message, report] = useState('')
  function reset() {
    set('editing')
    report('')
    approve(undefined)
  }
  return { review, approve, status, set, report, message, reset }
}

export type View = BookIntent['action']

export function isDraft(view: View) {
  return view === 'reverse' || view === 'account' || view === 'period' || view === 'opening' || view === 'journal'
}

export function home(view: View): View {
  if (view === 'reverse' || view === 'opening' || view === 'journal') return 'entries'
  return view === 'period' ? 'periods' : 'chart'
}

export function useBooks(guards: Guards) {
  const data = useData()
  const [view, select] = useState<View>('chart')
  const [fields, edit] = useState<Record<string, string>>({})
  const approval = useConfirmation(guards, number => {
    open(home(view))
    data.reload('Saved · Entry #' + number)
  })
  function open(next: View, values: Record<string, string> = {}) {
    guards.mark(isDraft(next) && Boolean(data.books?.company))
    select(next)
    edit(values)
    approval.reset()
    data.notify('')
  }
  useEffect(() => {
    if (data.books?.company && isDraft(view)) guards.mark(true)
  }, [view, data.books])
  useBookRequest(data, open)
  const preview = (change: unknown) => previewInput(data.books, change, approval)
  return { ...data, ...approval, open, view, fields, edit, preview }
}

export type Editor = ReturnType<typeof useBooks>

function previewInput(books: Books | undefined, change: unknown, approval: ReturnType<typeof useApprovalState>) {
  if (!books?.company) return
  const { company, entries, revision } = books
  const input = bookInputSchema.safeParse({ id: newId(), companyId: company.id, revision, change })
  if (!input.success) return approval.report(input.error.issues[0].message)
  const issue = validateChange(entries, input.data.change)
  if (issue) return approval.report(issue)
  approval.report('')
  approval.approve(input.data)
}

function useBookRequest(data: ReturnType<typeof useData>, open: Editor['open']) {
  usePromptRoute({ task: 'books', submit: text => {
    const intent = bookPrompt(text)
    if (intent) {
      open(intent.action, intent.fields)
      if (data.books) data.reload()
    }
  } })
}
