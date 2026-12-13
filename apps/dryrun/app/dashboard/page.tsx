'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DEFAULT_SPEC, parseLoose } from '@/lib/spec'

type AccountState = { status: string; email: string | null; canRun: boolean; hasBilling: boolean; targetUrl: string }
type Billing = {
  nextInvoice: { amountDue: number; date: number | null; lines: { description: string | null; amount: number }[] } | null
  creditLeft: number
} | null
type RunRow = { id: string; status: string; created_at: number; failed: number; checks: number }

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  locked: 'Payment failed',
  canceled: 'Canceled',
  pending: 'Checkout not finished',
  none: 'No plan',
  dev: 'Dev mode',
}

const CHAOS_LABEL: Record<string, string> = {
  none: 'normal webhooks',
  duplicate: 'duplicate webhooks',
  reorder: 'out-of-order webhooks',
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`
const date = (seconds: number | null) => (seconds ? new Date(seconds * 1000).toLocaleDateString() : '')
const ago = (ms: number) => {
  const minutes = Math.round((Date.now() - ms) / 60000)
  return minutes < 1 ? 'just now' : minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`
}

export default function Dashboard() {
  const router = useRouter()
  const [account, setAccount] = useState<AccountState>()
  const [billing, setBilling] = useState<Billing>(null)
  const [runs, setRuns] = useState<RunRow[]>([])
  const [targetUrl, setTargetUrl] = useState('')
  const [spec, setSpec] = useState(DEFAULT_SPEC)
  const [source, setSource] = useState('')
  const [draftNotes, setDraftNotes] = useState<string[]>([])
  const [scanNotes, setScanNotes] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const promise = useMemo(() => parseLoose(spec), [spec])

  const loadAccount = useCallback(async () => {
    const next = (await fetch('/api/account').then((r) => r.json())) as AccountState
    setAccount(next)
    setTargetUrl((current) => current || next.targetUrl)
  }, [])
  const loadBilling = useCallback(() => fetch('/api/account/billing').then((r) => r.json()).then(setBilling), [])
  const loadRuns = useCallback(() => fetch('/api/runs').then((r) => r.json()).then(setRuns), [])

  useEffect(() => {
    const sessionId = new URLSearchParams(window.location.search).get('session_id')
    const confirm = sessionId
      ? fetch('/api/account/confirm', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        }).then(() => window.history.replaceState(null, '', '/dashboard'))
      : Promise.resolve()

    confirm.then(() => {
      loadAccount()
      loadBilling()
      loadRuns()
    })
    const accountTimer = setInterval(loadAccount, 2000)
    const billingTimer = setInterval(loadBilling, 10000)
    return () => {
      clearInterval(accountTimer)
      clearInterval(billingTimer)
    }
  }, [loadAccount, loadBilling, loadRuns])

  async function post(path: string, payload: object, label: string) {
    setBusy(label)
    setError('')
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const body = await response.json()
    setBusy('')
    if (!response.ok) {
      setError(body.error)
      return null
    }
    return body
  }

  async function draft() {
    const body = await post('/api/draft', { source, current: spec }, 'draft')
    if (!body) return
    setSpec(body.yaml)
    setDraftNotes(body.notes)
    setScanNotes([])
  }

  async function scan() {
    const body = await post('/api/scan', { current: spec }, 'scan')
    if (!body) return
    setSpec(body.yaml)
    setScanNotes(body.notes)
  }

  async function run() {
    const body = await post('/api/run', { spec, targetUrl }, 'run')
    if (body) router.push(`/runs/${body.id}`)
  }

  async function demo(path: string) {
    await fetch(path, { method: 'POST' })
    loadAccount()
    loadBilling()
  }

  if (!account) return <p className="muted">Loading…</p>

  const scenarios = promise.scenarios ?? []
  const customerMonths = scenarios.reduce((sum, s) => sum + (s.months ?? 0), 0)
  const mismatches = scanNotes.filter((n) => n.startsWith('Mismatch')).length

  return (
    <>
      <div className="row spread" style={{ marginBottom: 24 }}>
        <div>
          <h1 className="page-title">New test run</h1>
          <span className="muted">Three steps: say what you promised, check it against Stripe, then fast-forward.</span>
        </div>
      </div>

      <div className="layout">
        <div>
          <div className="card step">
            <span className={`step-num ${draftNotes.length ? 'done' : ''}`}>1</span>
            <div>
              <h2>What did you promise customers?</h2>
              <span className="muted small">Paste your pricing page URL or the text from a contract. AI drafts the promise below.</span>
              <div className="row" style={{ marginTop: 12, flexWrap: 'nowrap' }}>
                <input
                  placeholder={`${targetUrl || 'https://your-app.com'}/pricing`}
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
                <button disabled={!!busy || !source.trim()} onClick={draft} style={{ whiteSpace: 'nowrap' }}>
                  {busy === 'draft' ? 'Reading…' : 'Draft with AI'}
                </button>
              </div>
              {draftNotes.map((note) => (
                <div key={note} className="callout small" style={{ marginTop: 8 }}>{note}</div>
              ))}

              <div className="chips">
                {promise.plan && <span className="chip">{money(promise.plan.amount ?? 0)} / month</span>}
                {promise.plan && <span className="chip">{promise.plan.trial_days}-day trial</span>}
                {promise.credits_per_paid_invoice ? <span className="chip">{promise.credits_per_paid_invoice} credits per paid month</span> : null}
                {promise.coupon && (
                  <span className="chip">
                    {promise.coupon.code}: {promise.coupon.percent_off}% off for {promise.coupon.months} months
                  </span>
                )}
                {promise.access && (
                  <span className="chip">Failed payment: {promise.access.past_due ? 'keeps access' : 'loses access'}</span>
                )}
              </div>
            </div>
          </div>

          <div className="card step">
            <span className={`step-num ${scanNotes.length ? 'done' : ''}`}>2</span>
            <div>
              <div className="row spread">
                <div>
                  <h2>Check it against Stripe</h2>
                  <span className="muted small">Reads your prices and coupons and builds a scenario for each risk.</span>
                </div>
                <button className="secondary" disabled={!!busy} onClick={scan}>
                  {busy === 'scan' ? 'Scanning…' : 'Scan Stripe'}
                </button>
              </div>
              {scanNotes.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  {scanNotes.map((note) => (
                    <div key={note} className={`callout ${note.startsWith('Mismatch') ? 'bad' : ''}`}>{note}</div>
                  ))}
                </div>
              )}
              <table style={{ marginTop: 12 }}>
                <tbody>
                  {scenarios.map((s) => (
                    <tr key={s.name}>
                      <td><b>{s.name}</b></td>
                      <td className="muted small">
                        {s.months} {s.months > 1 ? 'months' : 'month'}, card {s.card === 'ok' ? 'succeeds' : 'fails'}, {CHAOS_LABEL[s.chaos]}
                        {s.coupon ? ', with coupon' : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <details style={{ marginTop: 12 }}>
                <summary>Edit the promise as YAML</summary>
                <textarea value={spec} onChange={(e) => setSpec(e.target.value)} spellCheck={false} />
              </details>
            </div>
          </div>

          <div className="card step">
            <span className="step-num">3</span>
            <div>
              <h2>Fast-forward and test</h2>
              <span className="muted small">
                Creates {scenarios.length} test customers in Stripe and simulates {customerMonths} customer-months. Takes about 3 minutes.
              </span>
              <label htmlFor="target">Your app URL</label>
              <input id="target" value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} />
              {error && <p className="error">{error}</p>}
              <div className="row" style={{ marginTop: 16 }}>
                <button className="big primary" onClick={run} disabled={!!busy || !account.canRun}>
                  {busy === 'run' ? 'Starting…' : 'Run tests'}
                </button>
                {mismatches > 0 && <span className="pill fail">{mismatches} mismatch found already</span>}
                {!account.canRun && <span className="muted small">Runs unlock when your plan is active.</span>}
              </div>
            </div>
          </div>
        </div>

        <aside>
          <div className="card">
            <div className="row spread">
              <h2>Your plan</h2>
              <span className={`pill ${account.status}`}>{STATUS_LABEL[account.status] ?? account.status}</span>
            </div>
            {account.email && <div className="muted small">{account.email}</div>}

            {account.hasBilling ? (
              <>
                <div className="stats" style={{ margin: '18px 0' }}>
                  <div className="stat"><b>{billing ? money(billing.creditLeft) : '…'}</b><span>credit left</span></div>
                  <div className="stat">
                    <b>{billing?.nextInvoice ? money(billing.nextInvoice.amountDue) : '…'}</b>
                    <span>due {billing?.nextInvoice ? date(billing.nextInvoice.date) : ''}</span>
                  </div>
                </div>
                {billing?.nextInvoice && (
                  <table className="small">
                    <tbody>
                      {billing.nextInvoice.lines.map((line) => (
                        <tr key={line.description}>
                          <td className="muted">{line.description}</td>
                          <td className="mono right">{money(line.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <form action="/api/portal" method="post" style={{ marginTop: 16 }}>
                  <button className="secondary full" type="submit">Manage billing</button>
                </form>
                <details style={{ marginTop: 16 }}>
                  <summary>Demo controls</summary>
                  <div className="stack">
                    <button className="secondary full" onClick={() => demo('/api/dev/fail-payment')}>Fail a payment</button>
                    <button className="secondary full" onClick={() => demo('/api/dev/recover')}>Pay with a good card</button>
                  </div>
                </details>
              </>
            ) : (
              account.status !== 'dev' && (
                <div style={{ marginTop: 12 }}>
                  <p className="muted small">$49/month with 100 simulated customer-months included and $20 of usage credit.</p>
                  <form action="/api/checkout" method="post">
                    <button className="primary full" type="submit">Start plan</button>
                  </form>
                </div>
              )
            )}
          </div>

          <div className="card">
            <h2>Recent runs</h2>
            {runs.length === 0 ? (
              <p className="muted small">No runs yet.</p>
            ) : (
              <table style={{ marginTop: 8 }}>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id}>
                      <td><Link href={`/runs/${r.id}`} className="mono">{r.id}</Link></td>
                      <td className="muted small">{ago(r.created_at)}</td>
                      <td className="right">
                        {r.status === 'done' ? (
                          <span className={`pill ${r.failed ? 'fail' : 'pass'}`}>{r.failed ? `${r.failed} failed` : 'All passed'}</span>
                        ) : (
                          <span className={`pill ${r.status}`}>{r.status}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </aside>
      </div>
    </>
  )
}
