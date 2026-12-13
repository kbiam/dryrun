import Link from 'next/link'

export default function Home() {
  return (
    <>
      <h1>Crash tests for your Stripe billing.</h1>
      <p className="lead">
        Write down what your billing promises. DryRun fast-forwards months of Stripe time, throws duplicate and
        out-of-order webhooks at your app, and shows exactly where it breaks the promise.
      </p>
      <div className="row">
        <form action="/api/checkout" method="post">
          <button type="submit">Start for $49/month</button>
        </form>
        <Link href="/dashboard" className="button secondary">Open dashboard</Link>
      </div>

      <div className="steps">
        <div className="card">
          <b>1. Write the promise</b>
          <span className="muted">Trial length, price, who keeps access when a card fails.</span>
        </div>
        <div className="card">
          <b>2. Run months in minutes</b>
          <span className="muted">Stripe test clocks move time forward while we replay and reorder webhooks.</span>
        </div>
        <div className="card">
          <b>3. See what broke</b>
          <span className="muted">Every invoice and access decision checked, with the exact event that caused it.</span>
        </div>
      </div>
    </>
  )
}
