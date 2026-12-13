'use client'

import { useEffect, useState } from 'react'
import type { Mode, User } from '@/lib/db'

type State = {
  mode: Mode
  users: (User & { hasAccess: boolean })[]
  events: { id: number; event_id: string; type: string; note: string }[]
  dryrunUrl: string
}

const BUGS = [
  { bug: 'Counts a retried webhook twice, so credits double', fix: 'Claims each event id once' },
  { bug: 'Trusts webhook order, so a stale event overwrites the status', fix: 'Re-reads the subscription from Stripe' },
  { bug: 'Keeps access when a payment fails (past_due)', fix: 'Only active and trialing get access' },
  { bug: 'LAUNCH50 is set to "forever" in Stripe, not 3 months', fix: 'LAUNCH50 lasts 3 months' },
]

export default function Admin() {
  const [state, setState] = useState<State>()

  const load = () => fetch('/api/state').then((r) => r.json()).then(setState)

  useEffect(() => {
    load()
    const timer = setInterval(load, 1500)
    return () => clearInterval(timer)
  }, [])

  const post = async (path: string, body?: object) => {
    await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) })
    load()
  }

  if (!state) return <p className="muted">Loading…</p>
  const buggy = state.mode === 'buggy'

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Acme admin</h1>
          <span className="muted">A sample SaaS that DryRun tests. It bills $20/month through Stripe.</span>
        </div>
        <a className="button secondary" href={`${state.dryrunUrl}/dashboard`}>Back to DryRun →</a>
      </div>

      <div className="card">
        <div className="row spread">
          <div>
            <h2>Billing code</h2>
            <span className="muted small">
              {buggy
                ? 'Shipped with 4 bugs that real teams have shipped. DryRun should find all of them.'
                : 'The fixed version. Run DryRun again and every check should pass.'}
            </span>
          </div>
          <div className="row">
            <span className={`pill ${buggy ? 'fail' : 'pass'}`}>{buggy ? '4 bugs live' : 'Fixed'}</span>
            <button className="primary" onClick={() => post('/api/mode', { mode: buggy ? 'fixed' : 'buggy' })}>
              {buggy ? 'Ship the fix' : 'Put the bugs back'}
            </button>
            <button className="secondary" onClick={() => post('/api/reset')}>Reset data</button>
          </div>
        </div>
        <table style={{ marginTop: 12 }}>
          <tbody>
            {BUGS.map((b) => (
              <tr key={b.bug}>
                <td style={{ width: 28 }}><span className={`dot ${buggy ? 'fail' : 'pass'}`} /></td>
                <td>{buggy ? b.bug : b.fix}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Customers</h2>
        <span className="muted small">Created by DryRun runs. Each one is a fake customer on its own Stripe test clock.</span>
        {state.users.length === 0 ? (
          <p className="muted">No customers yet. Start a DryRun run.</p>
        ) : (
          <table style={{ marginTop: 12 }}>
            <thead>
              <tr><th>Customer</th><th>Status</th><th>Access</th><th>Credits</th></tr>
            </thead>
            <tbody>
              {state.users.map((u) => (
                <tr key={u.customer_id}>
                  <td className="mono">{u.customer_id}</td>
                  <td>{u.status}</td>
                  <td><span className={`pill ${u.hasAccess ? 'pass' : 'fail'}`}>{u.hasAccess ? 'Yes' : 'No'}</span></td>
                  <td>{u.credits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2>Webhook log</h2>
        <span className="muted small">What Acme did with each event it received.</span>
        <table style={{ marginTop: 12 }}>
          <tbody>
            {state.events.map((e) => (
              <tr key={e.id}>
                <td className="mono">{e.event_id}</td>
                <td>{e.type}</td>
                <td>{e.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
