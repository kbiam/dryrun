'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { DEFAULT_SPEC, parseLoose } from '@/lib/spec'
import { ActivateCard, money, useAccount } from '../../account'

const CHAOS_LABEL: Record<string, string> = {
  none: 'Normal webhooks',
  duplicate: 'Duplicate webhooks',
  reorder: 'Out-of-order webhooks',
}

export default function NewRun() {
  const router = useRouter()
  const { account } = useAccount()
  const [targetUrl, setTargetUrl] = useState('')
  const [spec, setSpec] = useState(DEFAULT_SPEC)
  const [source, setSource] = useState('')
  const [draftNotes, setDraftNotes] = useState<string[]>([])
  const [scanNotes, setScanNotes] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  const rules = useMemo(() => parseLoose(spec), [spec])

  useEffect(() => {
    if (account) setTargetUrl((current) => current || account.targetUrl)
  }, [account])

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

  if (!account) return <p className="muted">Loading…</p>

  const scenarios = rules.scenarios ?? []
  const customerMonths = scenarios.reduce((sum, s) => sum + (s.months ?? 0), 0)
  const mismatches = scanNotes.filter((n) => n.startsWith('Mismatch'))
  const isAcme = targetUrl.replace(/\/$/, '') === account.targetUrl.replace(/\/$/, '')

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">New test run</h1>
          <span className="muted">Set the billing rules, check them against Stripe, then fast-forward.</span>
        </div>
      </div>

      <ActivateCard account={account} />

      <div className="card">
        <div className="label">App under test</div>
        <div className="target-banner">
          <span className="target-logo">{isAcme ? 'A' : '?'}</span>
          <div>
            <input value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} aria-label="App URL" />
            <div className="muted small" style={{ marginTop: 6 }}>
              {isAcme
                ? 'Acme, the sample app with 4 planted billing bugs. Replace the URL to test your own app.'
                : 'Your app must accept Stripe webhooks at /api/webhook and answer GET /dryrun/access.'}
            </div>
          </div>
          {isAcme && (
            <a className="button secondary" href={`${targetUrl}/pricing`} target="_blank" rel="noreferrer">Acme pricing ↗</a>
          )}
        </div>
      </div>

      <div className="card step">
        <span className={`step-num ${draftNotes.length ? 'done' : ''}`}>1</span>
        <div>
          <div className="row spread">
            <h2>Billing rules</h2>
            <span className="pill plain">Prefilled for Acme</span>
          </div>
          <span className="muted small">What you promised customers. Paste a pricing page or contract and AI drafts the rules.</span>
          <div className="row" style={{ marginTop: 12, flexWrap: 'nowrap' }}>
            <input placeholder={`${targetUrl}/pricing`} value={source} onChange={(e) => setSource(e.target.value)} />
            <button disabled={!!busy || !source.trim()} onClick={draft} style={{ whiteSpace: 'nowrap' }}>
              {busy === 'draft' ? 'Reading…' : 'Draft with AI'}
            </button>
          </div>
          {isAcme && !source && (
            <button className="link small" style={{ marginTop: 8 }} onClick={() => setSource(`${targetUrl}/pricing`)}>
              Use Acme&apos;s pricing page
            </button>
          )}
          {draftNotes.map((note) => (
            <div key={note} className="callout small" style={{ marginTop: 8 }}>{note}</div>
          ))}

          <div className="rules">
            {rules.plan && (
              <div><span>Price</span><b>{money(rules.plan.amount ?? 0)} / month</b></div>
            )}
            {rules.plan && (
              <div><span>Trial</span><b>{rules.plan.trial_days} days</b></div>
            )}
            {rules.credits_per_paid_invoice ? (
              <div><span>Credits</span><b>{rules.credits_per_paid_invoice} per paid month</b></div>
            ) : null}
            {rules.coupon && (
              <div><span>Coupon</span><b>{rules.coupon.code}: {rules.coupon.percent_off}% off, {rules.coupon.months} months</b></div>
            )}
            {rules.access && (
              <div><span>Failed payment</span><b>{rules.access.past_due ? 'Keeps access' : 'Loses access'}</b></div>
            )}
          </div>
          <details style={{ marginTop: 12 }}>
            <summary>Edit rules as YAML</summary>
            <textarea value={spec} onChange={(e) => setSpec(e.target.value)} spellCheck={false} />
          </details>
        </div>
      </div>

      <div className="card step">
        <span className={`step-num ${scanNotes.length ? 'done' : ''}`}>2</span>
        <div>
          <div className="row spread">
            <div>
              <h2>Check against Stripe</h2>
              <span className="muted small">Reads your real prices and coupons, flags mismatches and picks the test scenarios.</span>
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
            <thead>
              <tr><th>Scenario</th><th>Length</th><th>Card</th><th>Webhooks</th></tr>
            </thead>
            <tbody>
              {scenarios.map((s) => (
                <tr key={s.name}>
                  <td><b>{s.name}</b>{s.coupon ? <span className="muted"> · coupon</span> : null}</td>
                  <td className="muted">{s.months} {s.months > 1 ? 'months' : 'month'}</td>
                  <td className="muted">{s.card === 'ok' ? 'Succeeds' : 'Declined'}</td>
                  <td className="muted">{CHAOS_LABEL[s.chaos]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card step">
        <span className="step-num">3</span>
        <div>
          <h2>Fast-forward and verify</h2>
          <span className="muted small">
            Creates {scenarios.length} test customers in your Stripe sandbox, each on its own test clock, and simulates{' '}
            {customerMonths} customer-months. About 3 minutes.
          </span>
          {error && <p className="error">{error}</p>}
          <div className="row" style={{ marginTop: 16 }}>
            <button className="big primary" onClick={run} disabled={!!busy || !account.canRun}>
              {busy === 'run' ? 'Starting…' : `Run ${scenarios.length} scenarios →`}
            </button>
            {mismatches.length > 0 && <span className="pill fail">{mismatches.length} mismatch already found</span>}
            {!account.canRun && <span className="muted small">Activate your workspace to run tests.</span>}
          </div>
        </div>
      </div>
    </>
  )
}
