'use client'

import { useEffect, useState } from 'react'
import type { Mode, User } from '@/lib/db'

type State = {
  mode: Mode
  users: (User & { hasAccess: boolean })[]
  events: { id: number; event_id: string; type: string; note: string }[]
}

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

  return (
    <>
      <div className="callout" style={{ marginBottom: 16 }}>
        Acme is a sample SaaS that DryRun tests in the demo. It bills $20/month through Stripe and handles webhooks
        the way many real apps do, bugs included.
      </div>
      <div className="card">
        <div className="row spread">
          <div>
            <h2>Webhook handler</h2>
            <span className="muted">
              {state.mode === 'buggy'
                ? 'No event-id dedup, trusts event order, lets past_due users in, and LAUNCH50 is set to forever in Stripe.'
                : 'Claims each event id once, re-reads the subscription from Stripe, only active and trialing get access, LAUNCH50 lasts 3 months.'}
            </span>
          </div>
          <div className="row">
            <span className={`pill ${state.mode === 'buggy' ? 'fail' : 'pass'}`}>{state.mode === 'buggy' ? 'Buggy' : 'Fixed'}</span>
            <button className="primary" onClick={() => post('/api/mode', { mode: state.mode === 'buggy' ? 'fixed' : 'buggy' })}>
              {state.mode === 'buggy' ? 'Ship the fix' : 'Back to buggy'}
            </button>
            <button className="secondary" onClick={() => post('/api/reset')}>Reset data</button>
          </div>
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
