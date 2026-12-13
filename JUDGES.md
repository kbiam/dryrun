# DryRun: judge notes

**Crash tests for Stripe billing.** We fast-forward months of real Stripe time, send your app the messy webhooks Stripe really produces, and check that your billing keeps the promises on your pricing page.

## Problem

Billing bugs need time (trials ending, renewals, coupons expiring) and mess (retried, duplicated or out-of-order webhooks). Teams test neither, so the bugs reach paying customers.

- **better-auth** (Nov 2026): an old `subscription.updated` event overwrote a newer one, and paying users were locked out as `past_due`.
- **TanStack Ship** (2026): a retried `invoice.paid` credited 18 accounts twice. In their words, they "implemented authenticity but not idempotency".

Stripe documents both behaviours. The bugs shipped anyway because nothing tested them.

**Customer:** small SaaS teams on Stripe Billing. **Price:** $49/month plus 0.1% of MRR above $10k, measured from a read-only Stripe key and billed through a Stripe meter, plus $20 of credit at signup.

## How it works

1. **Promise.** The billing rules: price, trial, coupon, credits per paid month, and who gets access in each status.
   - **AI draft:** OpenAI `gpt-5.6-luna` reads the pricing page and drafts the promise.
   - **Stripe scan:** reads the real prices and coupons, builds the scenarios, and flags mismatches before anything runs, for example "LAUNCH50: promise 3 months, Stripe forever".
2. **Runner.** Each scenario gets its own Stripe Test Clock, customer, card and subscription. The clock moves forward a month at a time, and each check waits until Stripe has actually tried to charge.
3. **Chaos forwarder.** Stripe's webhooks reach the app through DryRun, which sends some twice at the same moment and replays old ones after new ones. Each event is re-signed the way Stripe signs it.
4. **Oracle.** Plain code that works out the correct invoice and access from the promise alone.
5. **Checks.** After every simulated month DryRun checks the invoice amount, the number of paid invoices, the status, access and credits. A failed row shows the exact webhook events behind it.

**Trust:** AI only helps write the promise. Deterministic code decides pass or fail.

## Stripe usage

| Area | Features |
|---|---|
| Testing engine | Test Clocks, Customers, PaymentMethods, Subscriptions, Coupons and Promotion Codes, Invoices, webhook signatures, webhook endpoints |
| DryRun's own billing | Checkout, Billing Meter with tiered metered price, Credit Grants, invoice preview, credit balance summary, Customer Portal, webhooks (`checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.deleted`) |

Our own webhook handler deduplicates events by ID. The welcome credit is granted only once.

## Demo (about 3 minutes)

1. Sign up through Stripe Checkout with card 4242. The dashboard shows the plan as active, the $20 credit and the next invoice.
2. Paste Acme's pricing page, click **Draft with AI**, then **Build from Stripe**. The coupon mismatch is flagged.
3. Click **Run**. Four of five scenarios break:

| Scenario | Expected | Actual |
|---|---|---|
| LAUNCH50, month 4 | $20.00 | $10.00 |
| Retried `invoice.paid` | 100 credits | 200 |
| Out-of-order events | active | trialing |
| Card fails | no access | access |

4. Open a red row to see the events behind it, for example `invoice.paid evt_…: sent twice at once`.
5. Click **Ship the fix** in Acme, run again, and every check passes.
6. Click **Fail a payment**. The `invoice.payment_failed` webhook locks the Run button live, and paying with a good card unlocks it.

**Tested on a real Stripe sandbox:** the run with the bugs passed 75 checks and failed only on the 4 planted bugs. The fixed run passed 80 of 80. The full signup-to-portal flow was tested in a browser.

## Likely questions

- **Can't Stripe build this?** Stripe can't test your code, and it can't see what your pricing page or contracts promise. We check billing against what you told customers.
- **Why not write tests?** Simulating months of billing and retried webhooks by hand is slow, so teams skip it. TanStack only added replay tests after their incident.
- **Real or mocked?** Real: Stripe test clocks, invoices and webhooks.
- **What did you learn?**
  - Indian Stripe accounts need a customer name and address before charging cards abroad.
  - With test clocks, Stripe waits an hour of simulated time after `invoice.created` before charging, so we advance 2 extra hours.

## Open items

- Deploy it. It needs a long-running server, so Vercel serverless won't work.
- Find a named customer abroad and agree a price with them.
- Keep a finished run open as a backup, because a live run takes a few minutes.
