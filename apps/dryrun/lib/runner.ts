import type Stripe from 'stripe'
import { db, type Run } from './db'
import { env } from './env'
import { expectedAt } from './oracle'
import { parseSpec, type Scenario, type Spec } from './spec'
import { targetStripe } from './stripe'
import { reportUsage } from './billing'
import { linkCustomer, trace } from './trace'

const SETTLE_MS = Number(process.env.SETTLE_MS ?? 6000)
const DAY = 86400
const INVOICE_GRACE = 2 * 3600
const TEST_ADDRESS = { line1: '510 Townsend St', city: 'San Francisco', state: 'CA', postal_code: '94103', country: 'US' }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`
const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const stepName = (step: number) => (step === 0 ? 'Signup' : `Month ${step}`)

function stepTime(start: number, trialDays: number, step: number) {
  if (step === 0) return start
  const date = new Date((start + (trialDays + 1) * DAY) * 1000)
  date.setUTCMonth(date.getUTCMonth() + step - 1)
  return Math.floor(date.getTime() / 1000)
}

async function waitForClock(stripe: Stripe, clockId: string) {
  const deadline = Date.now() + 300_000
  while (Date.now() < deadline) {
    const clock = await stripe.testHelpers.testClocks.retrieve(clockId)
    if (clock.status === 'ready') return
    if (clock.status === 'internal_failure') throw new Error(`Test clock ${clockId} failed`)
    await sleep(1000)
  }
  throw new Error(`Test clock ${clockId} did not finish advancing`)
}

async function advanceClock(stripe: Stripe, clockId: string, frozenTime: number) {
  await stripe.testHelpers.testClocks.advance(clockId, { frozen_time: frozenTime })
  await waitForClock(stripe, clockId)
}

async function waitForPaymentAttempt(stripe: Stripe, customerId: string) {
  const deadline = Date.now() + 90_000
  while (Date.now() < deadline) {
    const [latest] = (await stripe.invoices.list({ customer: customerId, limit: 1 })).data
    if (latest && (latest.status === 'paid' || latest.attempt_count > 0)) return
    await sleep(2000)
  }
}

const insertResult = db.prepare(
  `insert into results (run_id, scenario, step, check_name, expected, actual, pass, detail)
   values (?, ?, ?, ?, ?, ?, ?, ?)`
)

const EVENTS_BY_CHECK: Record<string, string> = {
  'Invoice amount': 'invoice.%',
  'Paid invoices': 'invoice.%',
  'Status in app': 'customer.subscription.%',
  'Has access': 'customer.subscription.%',
  Credits: 'invoice.paid',
}

function eventTrail(customerId: string, check: string) {
  const rows = db
    .prepare('select event_id, type, action from chaos_log where customer_id = ? and type like ? order by id desc limit 6')
    .all(customerId, EVENTS_BY_CHECK[check] ?? '%') as { event_id: string; type: string; action: string }[]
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
    insertResult.run(run.id, scenario.name, step, name, exp, act, pass ? 1 : 0, pass ? null : eventTrail(customerId, name))
    if (!pass) trace(run.id, scenario.name, 'check', `${name}: expected ${exp}, got ${act}`, { tone: 'bad', detail: stepName(step) })
  }
  const passed = checks.filter((c) => c[3]).length
  if (passed === checks.length) {
    trace(run.id, scenario.name, 'check', `${stepName(step)}: all ${passed} checks passed`, {
      tone: 'ok',
      detail: `invoice ${money(latestAmount)} · status ${app.status} · ${app.credits} credits`,
    })
  }
}

async function promotionCodeId(stripe: Stripe, code: string) {
  const codes = await stripe.promotionCodes.list({ code, active: true, limit: 1 })
  if (!codes.data[0]) throw new Error(`Promotion code ${code} is not active in Stripe`)
  return codes.data[0].id
}

async function runScenario(run: Run, spec: Spec, scenario: Scenario) {
  const stripe = targetStripe()
  const start = Math.floor(Date.now() / 1000)

  const clock = await stripe.testHelpers.testClocks.create({ frozen_time: start, name: scenario.name.slice(0, 300) })
  const customer = await stripe.customers.create({
    test_clock: clock.id,
    name: scenario.name,
    address: TEST_ADDRESS,
    metadata: { dryrun_run: run.id },
  })
  linkCustomer(customer.id, run.id, scenario.name)
  db.prepare('insert or replace into chaos_rules (customer_id, mode, target_url) values (?, ?, ?)').run(
    customer.id,
    scenario.chaos,
    run.target_url
  )
  trace(run.id, scenario.name, 'clock', `Test clock starts at ${day(start)}`, { simTime: start, detail: clock.id })

  const card = scenario.card === 'fails' ? 'pm_card_chargeCustomerFail' : 'pm_card_visa'
  const paymentMethod = await stripe.paymentMethods.attach(card, { customer: customer.id })
  await stripe.customers.update(customer.id, { invoice_settings: { default_payment_method: paymentMethod.id } })
  await stripe.subscriptions.create({
    customer: customer.id,
    items: [{ price: spec.plan.price_id ?? env('TARGET_PRICE_ID') }],
    trial_period_days: spec.plan.trial_days,
    discounts: scenario.coupon ? [{ promotion_code: await promotionCodeId(stripe, spec.coupon!.code) }] : undefined,
  })

  trace(
    run.id,
    scenario.name,
    'dryrun',
    `Signed up a test customer: ${scenario.card === 'fails' ? 'card that gets declined' : 'card that works'}, ${spec.plan.trial_days}-day trial${scenario.coupon ? `, code ${spec.coupon!.code}` : ''}`,
    { detail: customer.id }
  )

  await sleep(SETTLE_MS)
  await checkStep(run, spec, scenario, 0, customer.id)

  for (let step = 1; step <= scenario.months; step++) {
    const target = stepTime(start, spec.plan.trial_days, step)
    trace(run.id, scenario.name, 'clock', `Fast-forward to ${day(target)}`, {
      simTime: target,
      detail: step === 1 ? 'Trial ends, first renewal' : `Renewal ${step}`,
    })
    await advanceClock(stripe, clock.id, target)
    await sleep(3000)
    await advanceClock(stripe, clock.id, target + INVOICE_GRACE)
    await waitForPaymentAttempt(stripe, customer.id)
    await sleep(SETTLE_MS)
    await checkStep(run, spec, scenario, step, customer.id)
  }
}

async function deleteOldClocks() {
  const stripe = targetStripe()
  const cutoff = Math.floor(Date.now() / 1000) - 2 * 3600
  for await (const clock of stripe.testHelpers.testClocks.list({ limit: 100 })) {
    if (clock.created >= cutoff || clock.status === 'advancing') continue
    for await (const customer of stripe.customers.list({ test_clock: clock.id, limit: 3 })) {
      db.prepare('delete from chaos_rules where customer_id = ?').run(customer.id)
    }
    await stripe.testHelpers.testClocks.del(clock.id)
  }
}

export async function executeRun(runId: string) {
  const run = db.prepare('select * from runs where id = ?').get(runId) as Run
  const spec = parseSpec(run.spec)
  await deleteOldClocks()

  await Promise.all(
    spec.scenarios.map((scenario) =>
      runScenario(run, spec, scenario).catch((error: Error) => {
        insertResult.run(run.id, scenario.name, -1, 'Scenario crashed', 'runs to the end', error.message, 0, error.stack ?? null)
        trace(run.id, scenario.name, 'check', `Scenario crashed: ${error.message}`, { tone: 'bad' })
      })
    )
  )

  const customerMonths = spec.scenarios.reduce((sum, s) => sum + s.months, 0)
  await reportUsage(run.account_id, customerMonths)
}
