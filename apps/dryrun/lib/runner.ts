import type Stripe from 'stripe'
import { db, type Run } from './db'
import { env } from './env'
import { expectedAt } from './oracle'
import { parseSpec, type Scenario, type Spec } from './spec'
import { targetStripe } from './stripe'
import { reportUsage } from './billing'

const SETTLE_MS = Number(process.env.SETTLE_MS ?? 6000)
const DAY = 86400

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`

function stepTime(start: number, trialDays: number, step: number) {
  if (step === 0) return start
  const date = new Date((start + (trialDays + 1) * DAY) * 1000)
  date.setUTCMonth(date.getUTCMonth() + step - 1)
  return Math.floor(date.getTime() / 1000)
}

async function waitForClock(stripe: Stripe, clockId: string) {
  const deadline = Date.now() + 180_000
  while (Date.now() < deadline) {
    const clock = await stripe.testHelpers.testClocks.retrieve(clockId)
    if (clock.status === 'ready') return
    if (clock.status === 'internal_failure') throw new Error(`Test clock ${clockId} failed`)
    await sleep(1000)
  }
  throw new Error(`Test clock ${clockId} did not finish advancing`)
}

const insertResult = db.prepare(
  `insert into results (run_id, scenario, step, check_name, expected, actual, pass, detail)
   values (?, ?, ?, ?, ?, ?, ?, ?)`
)

function eventTrail(customerId: string) {
  const rows = db
    .prepare('select event_id, type, action from chaos_log where customer_id = ? order by id desc limit 8')
    .all(customerId) as { event_id: string; type: string; action: string }[]
  return rows.reverse().map((r) => `${r.type} ${r.event_id}: ${r.action}`).join('\n')
}

async function checkStep(run: Run, spec: Spec, scenario: Scenario, step: number, customerId: string) {
  const stripe = targetStripe()
  const expected = expectedAt(spec, scenario, step)

  const invoices = await stripe.invoices.list({ customer: customerId, limit: 100 })
  const paidInvoices = invoices.data.filter((i) => i.status === 'paid' && i.amount_paid > 0).length
  const latestAmount = invoices.data[0]?.amount_due ?? 0

  const response = await fetch(`${run.target_url}/dryrun/access?customer=${customerId}`, { cache: 'no-store' })
  const app = response.ok
    ? ((await response.json()) as { hasAccess: boolean; status: string; credits: number })
    : { hasAccess: false, status: `HTTP ${response.status}`, credits: 0 }

  const checks: [string, string, string, boolean][] = [
    ['Invoice amount', money(expected.latestInvoiceAmount), money(latestAmount), Math.abs(expected.latestInvoiceAmount - latestAmount) <= 1],
    ['Paid invoices', String(expected.paidInvoices), String(paidInvoices), expected.paidInvoices === paidInvoices],
    ['Status in app', expected.status, app.status, expected.status === app.status],
    ['Has access', String(expected.hasAccess), String(app.hasAccess), expected.hasAccess === app.hasAccess],
    ['Credits', String(expected.credits), String(app.credits), expected.credits === app.credits],
  ]

  for (const [name, exp, act, pass] of checks) {
    insertResult.run(run.id, scenario.name, step, name, exp, act, pass ? 1 : 0, pass ? null : eventTrail(customerId))
  }
}

async function runScenario(run: Run, spec: Spec, scenario: Scenario) {
  const stripe = targetStripe()
  const start = Math.floor(Date.now() / 1000)

  const clock = await stripe.testHelpers.testClocks.create({ frozen_time: start, name: scenario.name.slice(0, 300) })
  const customer = await stripe.customers.create({
    test_clock: clock.id,
    name: scenario.name,
    metadata: { dryrun_run: run.id },
  })
  db.prepare('insert or replace into chaos_rules (customer_id, mode, target_url) values (?, ?, ?)').run(
    customer.id,
    scenario.chaos,
    run.target_url
  )

  const card = scenario.card === 'fails' ? 'pm_card_chargeCustomerFail' : 'pm_card_visa'
  const paymentMethod = await stripe.paymentMethods.attach(card, { customer: customer.id })
  await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: paymentMethod.id } })
  await stripe.subscriptions.create({
    customer: customer.id,
    items: [{ price: env('TARGET_PRICE_ID') }],
    trial_period_days: spec.plan.trial_days,
  })

  await sleep(SETTLE_MS)
  await checkStep(run, spec, scenario, 0, customer.id)

  for (let step = 1; step <= scenario.months; step++) {
    await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: stepTime(start, spec.plan.trial_days, step) })
    await waitForClock(stripe, clock.id)
    await sleep(SETTLE_MS)
    await checkStep(run, spec, scenario, step, customer.id)
  }
}

export async function executeRun(runId: string) {
  const run = db.prepare('select * from runs where id = ?').get(runId) as Run
  const spec = parseSpec(run.spec)

  await Promise.all(
    spec.scenarios.map((scenario) =>
      runScenario(run, spec, scenario).catch((error: Error) => {
        insertResult.run(run.id, scenario.name, -1, 'Scenario crashed', 'runs to the end', error.message, 0, error.stack ?? null)
      })
    )
  )

  const customerMonths = spec.scenarios.reduce((sum, s) => sum + s.months, 0)
  await reportUsage(run.account_id, customerMonths)
}
