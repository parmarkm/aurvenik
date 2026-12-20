import { useEffect, useRef, useState } from 'react'
import { ChevronDown, CircleCheck, CircleX, LoaderCircle, Play, Square } from 'lucide-react'
import { evaluations, type EvaluationId, type EvaluationResult } from '../../shared/evaluations'
import { ApiError, runCheck } from '../api'
import './workflows.css'

type Row = EvaluationResult & { elapsed: string; unavailable?: boolean }
type Results = Partial<Record<EvaluationId, Row>>

async function attempt(id: EvaluationId): Promise<Row> {
  const start = performance.now()
  const duration = () => ((performance.now() - start) / 1000).toFixed(1) + ' s'
  try {
    const result = await runCheck(id)
    return { ...result, elapsed: duration() }
  } catch (e) {
    const detail = e instanceof ApiError ? e.message : 'The check could not reach the counter.'
    return { id, elapsed: duration(), passed: false, unavailable: true, detail }
  }
}

function useQueue() {
  const [stopping, mark] = useState(false)
  const running = useRef(false)
  useEffect(() => () => { running.current = false }, [])
  function stop() {
    running.current = false
    mark(true)
  }
  return { running, stopping, stop, mark }
}

function useChecks() {
  const [results, record] = useState<Results>({})
  const [current, select] = useState<EvaluationId>()
  const { running, stopping, stop, mark } = useQueue()
  async function run(ids: EvaluationId[]) {
    if (running.current || current) return
    running.current = true
    if (ids.length > 1) record({})
    for (const id of ids) {
      select(id)
      const result = await attempt(id)
      record(previous => ({ ...previous, [id]: result }))
      if (!running.current || result.unavailable) break
    }
    running.current = false
    select(undefined)
    mark(false)
  }
  return { results, current, stopping, stop, run }
}

type Checks = ReturnType<typeof useChecks>
type Sample = { sample: typeof evaluations[number]; checks: Checks }

function State({ row, active }: { row?: Row; active: boolean }) {
  if (active) return <span><LoaderCircle size={16} className="animate-spin"/>Testing…</span>
  if (!row) return <span>Ready</span>
  return <span data-passed={row.passed}>
    {row.passed ? <CircleCheck size={16}/> : <CircleX size={16}/>}
    {row.passed ? 'Passed' : 'Failed'} · {row.elapsed}
  </span>
}

function SampleRow({ sample, checks }: Sample) {
  const { id, title, prompt, expected } = sample
  const row = checks.results[id]
  const active = checks.current === id
  return <li>
    <div className="sample-line">
      <b>{title}</b>
      <State row={row} active={active}/>
      <button type="button" disabled={!!checks.current} aria-label={'Test ' + title}
        onClick={() => checks.run([id])}><Play size={15}/></button>
    </div>
    <p>“{prompt}”</p>
    <small>Expected · {expected}</small>
    {!active && row && !row.passed && <p className="check-error">{row.detail}</p>}
  </li>
}

function Controls({ results, current, stopping, stop, run }: Checks) {
  const rows = Object.values(results)
  const passed = rows.filter(row => row.passed).length
  const task = evaluations.find(entry => entry.id === current)
  const label = task ? 'Checking ' + task.title : passed + ' passed · ' + (rows.length - passed) + ' failed'
  return <div className="checks-controls">
    {current ? <button type="button" className="secondary" disabled={stopping} onClick={stop}>
      <Square size={15}/>{stopping ? 'Stopping…' : 'Stop after this check'}
    </button> : <button type="button" className="primary" onClick={() => run(evaluations.map(item => item.id))}>
      <Play size={16}/>Run all checks
    </button>}
    <span aria-live="polite">{task || rows.length ? label : 'Choose one or run all.'}</span>
  </div>
}

export function WorkflowChecks({ request }: { request?: object } = {}) {
  const checks = useChecks()
  const panel = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (request && panel.current) panel.current.open = true
  }, [request])
  return <details className="workflow-checks" ref={panel}>
    <summary>Test AI workflows <ChevronDown size={18}/></summary>
    <p>Send these {evaluations.length} sample prompts one at a time to the saved model.
      Each check uses isolated practice data. Your business records stay unchanged.</p>
    <Controls {...checks}/>
    <ul>{evaluations.map(item => <SampleRow key={item.id} sample={item} checks={checks}/>)}</ul>
  </details>
}
