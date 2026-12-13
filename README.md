# DryRun

Crash tests for Stripe billing. Write down what your billing promises, and DryRun fast-forwards months of Stripe time with test clocks, sends duplicate and out-of-order webhooks to your app, and checks every invoice and access decision against the promise.

## Layout

```
apps/dryrun   the product: landing, Checkout signup, dashboard, runner, chaos forwarder
apps/acme     a sample SaaS with three planted webhook bugs, used as the app under test
```

## Setup

1. Two Stripe sandboxes: one for Acme (the app under test), one for DryRun's own billing.
2. `npm install`
3. `cp apps/dryrun/.env.example apps/dryrun/.env.local` and `cp apps/acme/.env.example apps/acme/.env.local`, then fill in the secret keys.
4. `npm run setup` creates the prices and the meter and prints their IDs for `.env.local`.
5. Install the Stripe CLI, then in two terminals run `npm run listen:chaos` and `npm run listen:billing` and copy the printed `whsec_…` secrets into `.env.local`.
6. `npm run dev`. DryRun runs on http://localhost:3000 and Acme on http://localhost:3001.

## Demo

1. Sign up on DryRun and pay with `4242 4242 4242 4242`.
2. Run the default promise against Acme. Three scenarios fail: a duplicate webhook double-credits, a stale event overwrites the status, and a failed card keeps access.
3. Click "Ship the fix" in Acme and run again. Everything passes.
4. Click "Fail a payment" on the dashboard. The `invoice.payment_failed` webhook locks runs.
