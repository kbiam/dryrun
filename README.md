# DryRun

Crash tests for Stripe billing. Write down what your billing promises, and DryRun fast-forwards months of Stripe time with test clocks, sends duplicate and out-of-order webhooks to your app, and checks every invoice and access decision against the promise.

## Layout

```
apps/dryrun   the product: landing, Checkout signup, dashboard, runner, chaos forwarder
apps/acme     a sample SaaS with four planted billing bugs, used as the app under test
```

## Setup

1. One Stripe sandbox works for both Acme and DryRun's own billing (two sandboxes also work).
2. `npm install`, and install the Stripe CLI.
3. Copy `apps/dryrun/.env.example` to `apps/dryrun/.env.local` and `apps/acme/.env.example` to `apps/acme/.env.local`. Fill in the Stripe secret key, and the OpenAI key and model for AI drafting.
4. `npm run setup` creates the prices, meter, coupons and portal configuration, and prints the IDs for `.env.local`.
5. Run `npm run listen:chaos` and `npm run listen:billing` in two terminals, then copy the printed `whsec_…` secret into `CHAOS_LISTEN_SECRET` and `DRYRUN_WEBHOOK_SECRET`.
6. `npm run dev`. DryRun runs on http://localhost:3000 and Acme on http://localhost:3001. The runner starts inside the DryRun server, so restart it after changing `lib/runner.ts`.

Indian Stripe accounts need a name and address on every customer for cross-border payments. The runner adds a US test address, and Checkout collects a billing address.

## Demo

1. Sign up on DryRun and pay with `4242 4242 4242 4242`. The dashboard shows the plan, the $20 credit and Stripe's preview of the next invoice.
2. Paste `http://localhost:3001/pricing` and click **Draft promise with AI**. Then click **Build scenarios from Stripe**, which flags that LAUNCH50 lasts forever in Stripe but 3 months on the pricing page.
3. Click **Run tests**. Four scenarios break: the coupon bills $10 instead of $20 in month 4, a duplicate webhook doubles credits, a stale event overwrites the status, and a failed card keeps access.
4. Click **Ship the fix** in Acme and run again. All checks pass.
5. Click **Demo: fail a payment** on the dashboard. The `invoice.payment_failed` webhook locks runs, and **Demo: pay with a good card** unlocks them.

## Stripe features used

Test Clocks, Customers, PaymentMethods, Subscriptions, Invoices, Coupons and Promotion Codes, webhook signatures, Checkout, Billing Meters with a tiered 0.1%-of-MRR price, restricted API keys for read-only MRR measurement, Credit Grants, invoice preview, credit balance summary, Customer Portal and webhook endpoints.
