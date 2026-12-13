'use client'

import { useCallback, useEffect, useState } from 'react'
import { ActivateCard, STATUS_LABEL, date, money, useAccount } from '../../account'

type Billing = {
  nextInvoice: { amountDue: number; date: number | null; lines: { description: string | null; amount: number }[] } | null
  creditLeft: number
} | null

export default function BillingPage() {
  const { account, reload } = useAccount()
  const [billing, setBilling] = useState<Billing>()
  const [busy, setBusy] = useState(false)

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

  if (!account || billing === undefined) return <p className="muted">Loading…</p>

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Billing</h1>
          <span className="muted">Your DryRun plan, usage and invoices, all handled by Stripe.</span>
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
              <div className="label">Usage credit left</div>
              <div className="big-number">{money(billing.creditLeft)}</div>
              <span className="muted small">Applied to usage before you pay for it.</span>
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
                <span className="muted small">Live preview from Stripe, including usage so far.</span>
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
            <h2>How usage is billed</h2>
            <p className="muted small" style={{ margin: '4px 0 0' }}>
              Every run reports simulated customer-months to a Stripe meter. One customer-month is one test customer billed for one
              month. The first 100 each month are included, then $0.05 each.
            </p>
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
