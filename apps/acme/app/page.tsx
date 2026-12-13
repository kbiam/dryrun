'use client'

import { useEffect, useState } from 'react'
import type { Mode, User } from '@/lib/db'

type State = {
  mode: Mode
  users: (User & { hasAccess: boolean })[]
  events: { id: number; event_id: string; type: string; note: string }[]
  dryrunUrl: string
}

const CHANGES = [
  'Each Stripe event is processed once, even when Stripe sends it twice',
  'Subscription status is read from Stripe, so a late, older event can’t overwrite it',
  'Customers whose payment failed lose access until they pay',
  'LAUNCH50 ends after 3 months, as the pricing page promises',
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
            <div className="row" style={{ gap: 8 }}>
              <h2 style={{ margin: 0 }}>Billing code</h2>
              <span className={`pill ${buggy ? 'plain' : 'pass'}`}>{buggy ? 'v1.0 · live' : 'v1.1 · live'}</span>
            </div>
            <span className="muted small">
              {buggy
                ? 'Turns Stripe webhooks into credits and access. It passes Acme’s own tests. Run DryRun to see how it holds up over months of real billing.'
                : 'Fixes from DryRun’s report are live. Run DryRun again to confirm every billing rule holds.'}
            </span>
          </div>
          {buggy && (
            <button className="primary" onClick={() => post('/api/mode', { mode: 'fixed' })}>Deploy v1.1</button>
          )}
        </div>

        {!buggy && (
          <div className="changelog">
            <div className="label">What changed in v1.1</div>
            {CHANGES.map((change) => (
              <div key={change}><span className="check">✓</span>{change}</div>
            ))}
          </div>
        )}

        <div className="card-foot small">
          {!buggy && (
            <button className="link" onClick={() => post('/api/mode', { mode: 'buggy' })}>Roll back to v1.0</button>
          )}
          <button className="link muted-link" onClick={() => post('/api/reset')}>Clear customers and log</button>
        </div>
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
