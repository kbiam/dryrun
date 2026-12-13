'use client'

import { useCallback, useEffect, useState } from 'react'
import { ActivateCard, STATUS_LABEL, date, money, useAccount } from '../../account'

type Billing = {
  nextInvoice: { amountDue: number; date: number | null; lines: { description: string | null; amount: number }[] } | null
  creditLeft: number
  revenue: { mrrCents: number; subscriptions: number; measuredAt: number } | null
} | null

const FREE_MRR_CENTS = 1_000_000
const fee = (mrrCents: number) => Math.max(0, mrrCents - FREE_MRR_CENTS) * 0.001
const EXAMPLES = [500_000, 10_000_000, 100_000_000]

export default function BillingPage() {
  const { account, reload } = useAccount()
  const [billing, setBilling] = useState<Billing>()
  const [busy, setBusy] = useState(false)
  const [key, setKey] = useState('')
  const [revenueError, setRevenueError] = useState('')

  const load = useCallback(() => fetch('/api/account/billing').then((r) => r.json()).then(setBilling), [])
  useEffect(() => {
    load()
  }, [load])

  async function simulate(path: string) {
    setBusy(true)
    await fetch(path, { method: 'POST' })
    await Promise.all([reload(), load()])
    setBusy(false)
  }

  async function connectRevenue(payload: { key?: string; sample?: boolean }) {
    setBusy(true)
    setRevenueError('')
    const response = await fetch('/api/account/revenue', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!response.ok) setRevenueError((await response.json()).error)
    else setKey('')
    await load()
    setBusy(false)
  }

  if (!account || billing === undefined) return <p className="muted">Loading…</p>

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Billing</h1>
          <span className="muted">Your DryRun plan, revenue fee and invoices, all handled by Stripe.</span>
        </div>
        {account.hasBilling && (
          <form action="/api/portal" method="post">
            <button className="secondary" type="submit">Manage in Stripe portal ↗</button>
          </form>
        )}
      </div>

      <ActivateCard account={account} />

      {account.hasBilling && billing && (
        <>
          <div className="grid-3">
            <div className="card">
              <div className="label">Plan</div>
              <div className="big-number">Team · $49<span className="muted small"> /month</span></div>
              <span className={`pill ${account.status}`}>{STATUS_LABEL[account.status] ?? account.status}</span>
            </div>
            <div className="card">
              <div className="label">Credit left</div>
              <div className="big-number">{money(billing.creditLeft)}</div>
              <span className="muted small">Applied to your revenue fee first.</span>
            </div>
            <div className="card">
              <div className="label">Next invoice</div>
              <div className="big-number">{billing.nextInvoice ? money(billing.nextInvoice.amountDue) : '—'}</div>
              <span className="muted small">{billing.nextInvoice ? `Due ${date(billing.nextInvoice.date)}` : 'Nothing due'}</span>
            </div>
          </div>

          {billing.nextInvoice && (
            <div className="card flush">
              <div className="card-head">
                <h2>Upcoming invoice</h2>
                <span className="muted small">Live preview from Stripe, including the revenue fee.</span>
              </div>
              <table>
                <tbody>
                  {billing.nextInvoice.lines.map((line) => (
                    <tr key={line.description}>
                      <td>{line.description}</td>
                      <td className="mono right">{money(line.amount)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td><b>Amount due</b></td>
                    <td className="mono right"><b>{money(billing.nextInvoice.amountDue)}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <div className="card">
            <div className="row spread">
              <div>
                <h2>Revenue</h2>
                <span className="muted small">
                  Pricing grows with your business: $49/month plus 0.1% of your monthly recurring revenue above $10k.
                </span>
              </div>
              {billing.revenue && (
                <div className="right">
                  <div className="big-number">{money(billing.revenue.mrrCents)} <span className="muted small">MRR</span></div>
                  <span className="muted small">
                    {billing.revenue.subscriptions} paying subscriptions · fee {money(fee(billing.revenue.mrrCents))}/month
                  </span>
                </div>
              )}
            </div>

            <div className="connect">
              <div>
                <b>{billing.revenue ? 'Update your MRR' : 'Connect your Stripe revenue'}</b>
                <ol className="muted small">
                  <li>In your Stripe dashboard, open Developers → API keys → Create restricted key.</li>
                  <li>Give it one permission: <b>Subscriptions: Read</b>. It can&apos;t charge or change anything.</li>
                  <li>Paste it here. We measure MRR once and never store the key.</li>
                </ol>
              </div>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input placeholder="rk_live_…" value={key} onChange={(e) => setKey(e.target.value)} type="password" autoComplete="off" />
                <button className="primary" disabled={busy || !key.trim()} onClick={() => connectRevenue({ key })} style={{ whiteSpace: 'nowrap' }}>
                  Measure MRR
                </button>
              </div>
              <button className="link small" disabled={busy} onClick={() => connectRevenue({ sample: true })}>
                No Stripe account handy? Use Acme&apos;s sandbox revenue
              </button>
              {revenueError && <p className="error">{revenueError}</p>}
            </div>

            <table className="small" style={{ marginTop: 16 }}>
              <thead>
                <tr><th>If your MRR is</th><th>Revenue fee</th><th className="right">Total per month</th></tr>
              </thead>
              <tbody>
                {EXAMPLES.map((mrr) => (
                  <tr key={mrr}>
                    <td>{money(mrr)}</td>
                    <td>{money(fee(mrr))}</td>
                    <td className="mono right">{money(4900 + fee(mrr))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {account.status !== 'dev' && (
            <div className="card sandbox">
              <div>
                <h2>Sandbox controls</h2>
                <span className="muted small">
                  Simulate your own card being declined to see how DryRun locks runs, then recover with a working card.
                </span>
              </div>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <button className="secondary" disabled={busy} onClick={() => simulate('/api/dev/fail-payment')}>Simulate a failed payment</button>
                <button className="secondary" disabled={busy} onClick={() => simulate('/api/dev/recover')}>Pay with a working card</button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )
}
