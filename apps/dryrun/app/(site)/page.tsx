import Link from 'next/link'

const CATCHES = [
  { tag: '×2', title: 'Double credits', body: 'Stripe retries a webhook and your app grants the same payment twice.', event: 'invoice.paid' },
  { tag: '↺', title: 'Stale status', body: 'An old event lands after a new one, and a paying user looks unpaid.', event: 'subscription.updated' },
  { tag: '∅', title: 'Free access', body: 'A card fails, the subscription goes past_due, and the user keeps Pro.', event: 'invoice.payment_failed' },
  { tag: '%', title: 'Endless coupons', body: '“50% off for 3 months” is set to forever in Stripe. Half your revenue, gone.', event: 'coupon.duration' },
]

function Stage() {
  return (
    <div className="stage">
      <div className="float f1"><span className="dot fail" /> invoice.paid <b>×2</b></div>
      <div className="float f2">Test clock <b>+30 days</b></div>
      <div className="float f3"><span className="dot pass" /> 75 checks passed</div>

      <div className="card preview">
        <div className="preview-head">
          <h3 style={{ margin: 0 }}>LAUNCH50 coupon</h3>
          <span className="pill fail">Broken</span>
        </div>
        <div className="preview-body">
          <div className="line head"><span>When</span><span>Check</span><span>Expected</span><span>Actual</span></div>
          <div className="line"><span>Month 1</span><span>Invoice</span><span className="mono">$10.00</span><span className="mono">$10.00</span></div>
          <div className="line"><span>Month 3</span><span>Invoice</span><span className="mono">$10.00</span><span className="mono">$10.00</span></div>
          <div className="line bad"><span>Month 4</span><span>Invoice</span><span className="mono">$20.00</span><span className="mono">$10.00</span></div>
          <div className="finding" style={{ marginTop: 12 }}>
            <h3>The discount never ends</h3>
            <span className="small">Pricing page says 3 months. Stripe applies it forever.</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function PromiseVisual() {
  return (
    <div className="mock">
      <div className="mock-input">
        <span className="mono">acme.com/pricing</span>
        <span className="mock-btn">Draft with AI</span>
      </div>
      <div className="chips">
        <span className="chip">$20.00 / month</span>
        <span className="chip">14-day trial</span>
        <span className="chip">100 credits per month</span>
        <span className="chip">LAUNCH50: 50% off, 3 months</span>
      </div>
    </div>
  )
}

const SCAN_ROWS = [
  { label: 'Price', value: '$20.00 / month', ok: true },
  { label: 'Trial', value: '14 days', ok: true },
  { label: 'LAUNCH50', value: 'Promise 3 months, Stripe says forever', ok: false },
]

function ScanVisual() {
  return (
    <div className="mock">
      {SCAN_ROWS.map((r) => (
        <div className={`mock-row ${r.ok ? '' : 'bad'}`} key={r.label}>
          <span className={`dot ${r.ok ? 'pass' : 'fail'}`} />
          <b>{r.label}</b>
          <span>{r.value}</span>
        </div>
      ))}
    </div>
  )
}

function TimelineVisual() {
  return (
    <div className="mock">
      <div className="timeline">
        {['Signup', 'Month 1', 'Month 2', 'Month 3', 'Month 4'].map((m, i) => (
          <div key={m} className={i === 1 ? 'bad' : ''}>
            <span className="dot-lg" />
            <span className="small">{m}</span>
          </div>
        ))}
      </div>
      <div className="mock-log mono">
        <div>invoice.paid <span className="muted">evt_1Q…a8</span></div>
        <div>invoice.paid <span className="muted">evt_1Q…a8 · retry</span></div>
        <div className="bad">credits 200, expected 100</div>
      </div>
    </div>
  )
}

const WORKS = [
  {
    title: 'Tell us what you promised',
    body: 'Paste your pricing page. AI turns it into a promise you can read and edit: price, trial, credits, coupons, and what happens when a card fails.',
    visual: <PromiseVisual />,
    tint: 'blue',
  },
  {
    title: 'Check it against Stripe',
    body: 'DryRun reads your prices and coupons and flags anything that contradicts the promise, before a single customer is billed.',
    visual: <ScanVisual />,
    tint: 'rose',
  },
  {
    title: 'Fast-forward a year',
    body: 'Test clocks run months of renewals in minutes while we duplicate and reorder webhooks. Every invoice and access decision is checked.',
    visual: <TimelineVisual />,
    tint: 'green',
  },
]

export default function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <h1 className="display">
            Ship billing.
            <br />
            <span>Skip the bugs.</span>
          </h1>
          <p className="lead">
            DryRun fast-forwards months of Stripe billing in minutes and checks every invoice, credit and access
            decision against what you promised customers.
          </p>
          <div className="row">
            <form action="/api/checkout" method="post">
              <button className="big primary" type="submit">Start testing</button>
            </form>
            <Link href="/dashboard" className="button secondary big">Open dashboard</Link>
          </div>
          <p className="muted small" style={{ marginTop: 16 }}>
            Runs in a Stripe sandbox. Pay with test card <span className="mono">4242 4242 4242 4242</span>, then try it on
            Acme, our sample SaaS.
          </p>
        </div>
        <Stage />
      </section>

      <section className="section" id="how">
        <h2 className="section-title">How DryRun works</h2>
        <p className="muted section-sub">Three steps, about three minutes, from pricing page to a list of bugs.</p>
        {WORKS.map((w, i) => (
          <div className="work" key={w.title}>
            <div className="work-text">
              <span className="step-num done">{i + 1}</span>
              <h3>{w.title}</h3>
              <p className="muted">{w.body}</p>
            </div>
            <div className={`work-visual ${w.tint}`}>{w.visual}</div>
          </div>
        ))}
      </section>

      <section className="section">
        <h2 className="section-title">The bugs that cost real money</h2>
        <p className="muted section-sub">Each one passes code review. They only show up months later, on paying customers.</p>
        <div className="grid-4">
          {CATCHES.map((c) => (
            <div className="card feature" key={c.title}>
              <div className="feature-icon">{c.tag}</div>
              <h3>{c.title}</h3>
              <p className="muted small" style={{ margin: '4px 0 14px' }}>{c.body}</p>
              <span className="chip mono small">{c.event}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="pricing">
        <h2 className="section-title">Pricing that grows with you</h2>
        <p className="muted section-sub">Billing risk grows with revenue, so DryRun does too. Unlimited runs on every plan.</p>
        <div className="card price">
          <div>
            <h2>$49/month + 0.1% of MRR above $10k</h2>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              Connect your revenue with a read-only Stripe key. We measure MRR, never store the key, and Stripe bills the fee
              automatically. New workspaces get $20 of credit.
            </p>
            <table className="small" style={{ marginTop: 16, maxWidth: 420 }}>
              <tbody>
                <tr><td>Under $10k MRR</td><td className="mono right">$49</td></tr>
                <tr><td>$100k MRR</td><td className="mono right">$139</td></tr>
                <tr><td>$1M MRR</td><td className="mono right">$1,039</td></tr>
              </tbody>
            </table>
          </div>
          <form action="/api/checkout" method="post">
            <button className="primary big" type="submit">Start testing</button>
          </form>
        </div>
      </section>
    </>
  )
}
