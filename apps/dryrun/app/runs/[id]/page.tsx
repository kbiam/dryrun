'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Fragment, useEffect, useState } from 'react'
import type { Result } from '@/lib/db'
import { explain } from '@/lib/explain'
import type { Scenario } from '@/lib/spec'

type RunState = {
  run: { id: string; status: string; error: string | null }
  scenarios: Scenario[]
  results: Result[]
}

const CHECKS_PER_STEP = 5
const CHAOS_LABEL = { none: 'Normal webhooks', duplicate: 'Duplicate webhooks', reorder: 'Out-of-order webhooks' }

const stepLabel = (step: number) => (step < 0 ? '—' : step === 0 ? 'Signup' : `Month ${step}`)

function scenarioProgress(scenario: Scenario, rows: Result[]) {
  if (rows.some((r) => r.step < 0)) return { finished: true, step: -1 }
  const step = rows.length ? Math.max(...rows.map((r) => r.step)) : -1
  const finished = step === scenario.months && rows.filter((r) => r.step === step).length >= CHECKS_PER_STEP
  return { finished, step }
}

function groupFindings(scenario: Scenario, failed: Result[]) {
  const groups = new Map<string, { why: ReturnType<typeof explain>; rows: Result[] }>()
  for (const r of failed) {
    const why = explain(scenario, r.check_name)
    const group = groups.get(why.title) ?? { why, rows: [] }
    group.rows.push(r)
    groups.set(why.title, group)
  }
  return [...groups.values()]
}

function ScenarioCard({ scenario, rows, runDone }: { scenario: Scenario; rows: Result[]; runDone: boolean }) {
  const [showAll, setShowAll] = useState(false)
  const [trail, setTrail] = useState<number>()
  const failed = rows.filter((r) => !r.pass)
  const { finished, step } = scenarioProgress(scenario, rows)
  const state = failed.length ? 'fail' : finished || runDone ? 'pass' : 'running'

  return (
    <div className={`card scenario ${state}`}>
      <div className="row spread">
        <div>
          <h2>{scenario.name}</h2>
          <span className="muted small">
            {CHAOS_LABEL[scenario.chaos]} · card {scenario.card === 'ok' ? 'succeeds' : 'fails'} · {scenario.months}{' '}
            {scenario.months > 1 ? 'months' : 'month'}
            {scenario.coupon ? ' · with coupon' : ''}
          </span>
        </div>
        {state === 'running' ? (
          <span className="pill running">{step < 0 ? 'Creating customer' : `${stepLabel(step)} of ${scenario.months}`}</span>
        ) : (
          <span className={`pill ${state}`}>{state === 'fail' ? 'Broken' : 'Passing'}</span>
        )}
      </div>

      {groupFindings(scenario, failed).map(({ why, rows: hits }) => (
        <div className="finding" key={why.title}>
          <h3>{why.title}</h3>
          <div className="small">{why.body}</div>
          <table className="small" style={{ margin: '8px 0' }}>
            <tbody>
              {hits.map((r) => (
                <tr key={r.id}>
                  <td>{stepLabel(r.step)}</td>
                  <td>Expected <b className="mono">{r.expected}</b></td>
                  <td>Actual <b className="mono">{r.actual}</b></td>
                  <td className="right">
                    {r.detail && (
                      <button className="link small" onClick={() => setTrail(trail === r.id ? undefined : r.id)}>
                        {trail === r.id ? 'Hide webhooks' : 'Webhooks'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {hits.map((r) => trail === r.id && <pre className="trail" key={r.id}>{r.detail}</pre>)}
          {why.fix && <div className="fix"><b>Fix:</b> {why.fix}</div>}
        </div>
      ))}

      {rows.length > 0 && (
        <div className="row" style={{ marginTop: 12 }}>
          <span className="muted small">{rows.length - failed.length} of {rows.length} checks passed</span>
          <button className="link small" onClick={() => setShowAll(!showAll)}>{showAll ? 'Hide checks' : 'Show all checks'}</button>
        </div>
      )}

      {showAll && (
        <table style={{ marginTop: 8 }}>
          <thead>
            <tr><th>When</th><th>Check</th><th>Expected</th><th>Actual</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.id}>
                <tr className={r.pass ? '' : 'failed'}>
                  <td>{stepLabel(r.step)}</td>
                  <td>{r.check_name}</td>
                  <td className="mono">{r.expected}</td>
                  <td className="mono">{r.actual}</td>
                  <td className="right"><span className={`pill ${r.pass ? 'pass' : 'fail'}`}>{r.pass ? 'Pass' : 'Fail'}</span></td>
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

export default function RunPage() {
  const { id } = useParams<{ id: string }>()
  const [state, setState] = useState<RunState>()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const load = async () => {
      const next = (await fetch(`/api/runs/${id}`).then((r) => r.json())) as RunState
      setState(next)
      if (next.run && !['done', 'failed'].includes(next.run.status)) timer = setTimeout(load, 1500)
    }
    load()
    return () => clearTimeout(timer)
  }, [id])

  if (!state?.run) return <p className="muted">Loading…</p>

  const runDone = ['done', 'failed'].includes(state.run.status)
  const rowsFor = (s: Scenario) => state.results.filter((r) => r.scenario === s.name)
  const finished = state.scenarios.filter((s) => scenarioProgress(s, rowsFor(s)).finished).length
  const broken = state.scenarios.filter((s) => rowsFor(s).some((r) => !r.pass))
  const passed = state.results.filter((r) => r.pass).length
  const months = state.scenarios.reduce((sum, s) => sum + s.months, 0)
  const ordered = runDone ? [...broken, ...state.scenarios.filter((s) => !broken.includes(s))] : state.scenarios
  const percent = runDone ? 100 : Math.round(((finished + 0.15) / state.scenarios.length) * 100)

  return (
    <>
      <div className="row spread">
        <div>
          <Link href="/dashboard" className="muted small">← Dashboard</Link>
          <h1 className="page-title" style={{ marginTop: 6 }}>
            {runDone
              ? broken.length
                ? `${broken.length} of ${state.scenarios.length} scenarios broke`
                : 'Every scenario kept the promise'
              : 'Fast-forwarding Stripe…'}
          </h1>
          <span className="muted">Run {state.run.id}</span>
        </div>
        <div className="stats">
          <div className="stat"><b>{passed}</b><span>checks passed</span></div>
          <div className="stat"><b style={{ color: state.results.length - passed ? 'var(--fail)' : undefined }}>{state.results.length - passed}</b><span>checks failed</span></div>
          <div className="stat"><b>{months}</b><span>customer-months simulated</span></div>
        </div>
      </div>

      <div className="progress"><div style={{ width: `${percent}%` }} /></div>

      {state.run.error && <p className="error">{state.run.error}</p>}

      {ordered.map((scenario) => (
        <ScenarioCard key={scenario.name} scenario={scenario} rows={rowsFor(scenario)} runDone={runDone} />
      ))}
    </>
  )
}
