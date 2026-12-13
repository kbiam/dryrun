'use client'

import { useParams } from 'next/navigation'
import { Fragment, useEffect, useState } from 'react'
import type { Result } from '@/lib/db'
import type { Scenario } from '@/lib/spec'

type RunState = {
  run: { id: string; status: string; error: string | null }
  scenarios: Scenario[]
  results: Result[]
}

const CHAOS_LABEL = { none: 'Normal delivery', duplicate: 'Duplicate webhooks', reorder: 'Out-of-order webhooks' }

const stepLabel = (step: number) => (step < 0 ? '—' : step === 0 ? 'Signup' : `Month ${step}`)

export default function RunPage() {
  const { id } = useParams<{ id: string }>()
  const [state, setState] = useState<RunState>()
  const [open, setOpen] = useState<number>()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const load = async () => {
      const next = (await fetch(`/api/runs/${id}`).then((r) => r.json())) as RunState
      setState(next)
      if (next.run && !['done', 'failed'].includes(next.run.status)) timer = setTimeout(load, 1000)
    }
    load()
    return () => clearTimeout(timer)
  }, [id])

  if (!state?.run) return <p className="muted">Loading…</p>

  const passed = state.results.filter((r) => r.pass).length
  const failed = state.results.length - passed

  return (
    <>
      <div className="row" style={{ marginTop: 24 }}>
        <h2>Run {state.run.id}</h2>
        <span className={`pill ${state.run.status}`}>{state.run.status}</span>
      </div>

      <div className="summary">
        <div><b>{passed}</b><span className="muted">checks passed</span></div>
        <div><b style={{ color: failed ? 'var(--fail)' : undefined }}>{failed}</b><span className="muted">checks failed</span></div>
      </div>

      {state.run.error && <p className="error">{state.run.error}</p>}

      {state.scenarios.map((scenario) => {
        const rows = state.results.filter((r) => r.scenario === scenario.name)
        const broken = rows.some((r) => !r.pass)
        return (
          <div className="card" key={scenario.name}>
            <div className="row spread">
              <div>
                <h2>{scenario.name}</h2>
                <span className="muted">
                  {CHAOS_LABEL[scenario.chaos]} · card {scenario.card === 'ok' ? 'succeeds' : 'fails'} · {scenario.months} month
                  {scenario.months > 1 ? 's' : ''}
                </span>
              </div>
              {rows.length > 0 && <span className={`pill ${broken ? 'fail' : 'pass'}`}>{broken ? 'Broken' : 'Passing'}</span>}
            </div>

            {rows.length === 0 ? (
              <p className="muted">Creating customer and advancing the clock…</p>
            ) : (
              <table style={{ marginTop: 12 }}>
                <thead>
                  <tr><th>When</th><th>Check</th><th>Expected</th><th>Actual</th><th /></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <Fragment key={r.id}>
                      <tr className={r.pass ? '' : 'failed'} onClick={() => !r.pass && setOpen(open === r.id ? undefined : r.id)}>
                        <td>{stepLabel(r.step)}</td>
                        <td>{r.check_name}</td>
                        <td className="mono">{r.expected}</td>
                        <td className="mono">{r.actual}</td>
                        <td><span className={`pill ${r.pass ? 'pass' : 'fail'}`}>{r.pass ? 'Pass' : 'Fail'}</span></td>
                      </tr>
                      {open === r.id && r.detail && (
                        <tr className="failed"><td colSpan={5}><pre className="trail">{r.detail}</pre></td></tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )
      })}
    </>
  )
}
