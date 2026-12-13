'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { type AccountState, ago, useAccount } from '../account'

type RunRow = {
  id: string
  status: string
  created_at: number
  target_url: string
  failed: number
  broken: number
  checks: number
  scenarios: number
  months: number
}

const HOW = [
  { title: 'Describe the billing rules', body: 'Price, trial, coupons, credits and who keeps access. AI can draft them from a pricing page.' },
  { title: 'Check them against Stripe', body: 'DryRun reads your prices and coupons and flags anything that contradicts the rules.' },
  { title: 'Fast-forward and verify', body: 'Test customers live through months of billing in minutes, with messy webhooks. Every step is checked.' },
]

function Setup({ account, hasRuns }: { account: AccountState; hasRuns: boolean }) {
  const activated = account.canRun || account.status === 'dev'
  if (activated && hasRuns) return null
  const locked = account.status === 'locked'

  const steps = [
    {
      done: activated,
      title: locked ? 'Fix your payment' : 'Activate your workspace',
      body: (
        <>
          $49/month plus 0.1% of MRR above $10k. This is a Stripe sandbox, so pay with test card{' '}
          <b className="mono">4242 4242 4242 4242</b>, any future date and any CVC.
        </>
      ),
      action: !activated && (
        <form action={locked ? '/api/portal' : '/api/checkout'} method="post">
          <button className="primary" type="submit">{locked ? 'Update card' : 'Activate'}</button>
        </form>
      ),
    },
    {
      done: hasRuns,
      title: 'Run your first test',
      body: 'Test Acme, our sample SaaS, or your own app. Takes about 3 minutes.',
      action: activated && !hasRuns && <Link href="/dashboard/new" className="button primary">New test run</Link>,
    },
    {
      done: account.revenueConnected,
      title: 'Connect your revenue',
      optional: true,
      body: 'Sets your price from your MRR, using a read-only Stripe key we never store.',
      action: activated && !account.revenueConnected && <Link href="/dashboard/billing" className="button secondary">Connect</Link>,
    },
  ]

  return (
    <div className="card setup">
      <div className="row spread">
        <h2>Get set up</h2>
        <span className="muted small">{steps.filter((s) => s.done).length} of {steps.length} done</span>
      </div>
      {steps.map((step) => (
        <div className={`setup-step ${step.done ? 'done' : ''}`} key={step.title}>
          <span className="setup-check">{step.done ? '✓' : ''}</span>
          <div>
            <b>{step.title}</b>
            {step.optional && <span className="muted small"> · optional</span>}
            <div className="muted small">{step.body}</div>
          </div>
          <div>{step.action}</div>
        </div>
      ))}
    </div>
  )
}

function Verdict({ run }: { run: RunRow }) {
  if (run.status === 'failed') return <span className="pill fail">Run failed</span>
  if (run.status !== 'done') return <span className="pill running">Running</span>
  return run.broken ? (
    <span className="pill fail">{run.broken} of {run.scenarios} broke</span>
  ) : (
    <span className="pill pass">All {run.scenarios} passed</span>
  )
}

export default function Overview() {
  const { account, reload } = useAccount()
  const [runs, setRuns] = useState<RunRow[]>()

  useEffect(() => {
    const sessionId = new URLSearchParams(window.location.search).get('session_id')
    const confirm = sessionId
      ? fetch('/api/account/confirm', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        }).then(() => {
          window.history.replaceState(null, '', '/dashboard')
          reload()
        })
      : Promise.resolve()

    const loadRuns = () => fetch('/api/runs').then((r) => r.json()).then(setRuns)
    confirm.then(loadRuns)
    const timer = setInterval(loadRuns, 4000)
    return () => clearInterval(timer)
  }, [reload])

  if (!account || !runs) return <p className="muted">Loading…</p>

  const last = runs[0]
  const activated = account.canRun || account.status === 'dev'

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Overview</h1>
          <span className="muted">Billing tests for the apps your team ships on Stripe.</span>
        </div>
        <Link href="/dashboard/new" className={`button ${activated ? 'primary' : 'secondary'}`}>New test run</Link>
      </div>

      <Setup account={account} hasRuns={runs.length > 0} />

      <div className="grid-3">
        <div className="card">
          <div className="label">App under test</div>
          <div className="app-id">
            <span className="target-logo">A</span>
            <div>
              <b>Acme</b>
              <div className="muted small mono">{new URL(account.targetUrl).host}</div>
            </div>
          </div>
          <p className="muted small" style={{ margin: '12px 0 0' }}>
            A sample SaaS that bills through Stripe.{' '}
            <a className="link" href={account.targetUrl} target="_blank" rel="noreferrer">Open admin ↗</a>
          </p>
        </div>

        <div className="card">
          <div className="label">Last run</div>
          {last ? (
            <>
              <div className="big-number">
                {last.status !== 'done' ? 'Running…' : last.broken ? `${last.broken} broken` : 'All passing'}
              </div>
              <div className="row spread">
                <span className="muted small">{ago(last.created_at)} · {last.failed} failed checks</span>
                <Link className="link small" href={`/runs/${last.id}`}>Open report →</Link>
              </div>
            </>
          ) : (
            <p className="muted small">No runs yet.</p>
          )}
        </div>

        <div className="card">
          <div className="label">Simulated so far</div>
          <div className="big-number">{runs.reduce((sum, r) => sum + r.months, 0)}</div>
          <span className="muted small">
            customer-months across {runs.length} {runs.length === 1 ? 'run' : 'runs'}.{' '}
            <Link className="link" href="/dashboard/billing">Usage →</Link>
          </span>
        </div>
      </div>

      {runs.length === 0 ? (
        <div className="card empty">
          <h2>How a test run works</h2>
          <span className="muted small">Your first run takes about 3 minutes.</span>
          <div className="grid-3" style={{ marginTop: 20 }}>
            {HOW.map((s, i) => (
              <div className="step" key={s.title}>
                <span className="step-num done">{i + 1}</span>
                <div>
                  <h3>{s.title}</h3>
                  <span className="muted small">{s.body}</span>
                </div>
              </div>
            ))}
          </div>
          {activated && (
            <Link href="/dashboard/new" className="button primary" style={{ marginTop: 20 }}>Start your first run</Link>
          )}
        </div>
      ) : (
        <div className="card flush">
          <div className="card-head">
            <h2>Test runs</h2>
          </div>
          <table className="runs">
            <thead>
              <tr><th>Run</th><th>App</th><th>Scenarios</th><th>Started</th><th>Result</th><th /></tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/runs/${r.id}`} className="mono">{r.id}</Link></td>
                  <td className="muted">{new URL(r.target_url).host}</td>
                  <td>{r.scenarios} · {r.months} customer-months</td>
                  <td className="muted">{ago(r.created_at)}</td>
                  <td><Verdict run={r} /></td>
                  <td className="right"><Link href={`/runs/${r.id}`} className="link small">View →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
