import type Stripe from 'stripe'
import { db, type Account } from './db'
import { env } from './env'
import { billingStripe, customerOf } from './stripe'

const meterEvent = () => process.env.DRYRUN_METER_EVENT ?? 'simulated_customer_months'

export async function reportUsage(accountId: string | null, customerMonths: number) {
  if (!accountId) return
  const account = db.prepare('select * from accounts where id = ?').get(accountId) as Account | undefined
  if (!account?.stripe_customer_id) return
  await billingStripe().billing.meterEvents.create({
    event_name: meterEvent(),
    payload: { stripe_customer_id: account.stripe_customer_id, value: String(customerMonths) },
  })
}

export async function createCheckout(accountId: string) {
  const appUrl = env('APP_URL')
  return billingStripe().checkout.sessions.create({
    mode: 'subscription',
    client_reference_id: accountId,
    billing_address_collection: 'required',
    line_items: [{ price: env('DRYRUN_BASE_PRICE_ID'), quantity: 1 }, { price: env('DRYRUN_METERED_PRICE_ID') }],
    success_url: `${appUrl}/dashboard?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl}/`,
  })
}

export async function activateFromSession(session: Stripe.Checkout.Session) {
  if (session.status !== 'complete' || !session.client_reference_id) return
  const customerId = customerOf(session)!
  const firstActivation =
    db
      .prepare(
        "update accounts set stripe_customer_id = ?, subscription_id = ?, email = ?, status = 'active' where id = ? and stripe_customer_id is null"
      )
      .run(customerId, session.subscription as string, session.customer_details?.email ?? null, session.client_reference_id)
      .changes === 1
  if (!firstActivation) return

  await billingStripe().billing.creditGrants.create({
    customer: customerId,
    name: 'Welcome credit',
    category: 'promotional',
    amount: { type: 'monetary', monetary: { currency: 'usd', value: 2000 } },
    applicability_config: { scope: { price_type: 'metered' } },
  })
}

export async function confirmCheckout(accountId: string, sessionId: string) {
  const session = await billingStripe().checkout.sessions.retrieve(sessionId)
  if (session.client_reference_id === accountId) await activateFromSession(session)
}

export async function billingOverview(account: Account) {
  const stripe = billingStripe()
  const customer = account.stripe_customer_id!
  const [preview, credit] = await Promise.all([
    stripe.invoices.createPreview({ customer, subscription: account.subscription_id ?? undefined }).catch(() => null),
    stripe.billing.creditBalanceSummary
      .retrieve({ customer, filter: { type: 'applicability_scope', applicability_scope: { price_type: 'metered' } } })
      .catch(() => null),
  ])

  return {
    nextInvoice: preview
      ? {
          amountDue: preview.amount_due,
          date: preview.next_payment_attempt ?? preview.period_end,
          lines: preview.lines.data.map((line) => ({ description: line.description, amount: line.amount })),
        }
      : null,
    creditLeft: credit?.balances[0]?.available_balance.monetary?.value ?? 0,
  }
}

export async function portalUrl(account: Account) {
  const session = await billingStripe().billingPortal.sessions.create({
    customer: account.stripe_customer_id!,
    return_url: `${env('APP_URL')}/dashboard`,
    configuration: process.env.DRYRUN_PORTAL_CONFIG_ID || undefined,
  })
  return session.url
}

async function chargeDemoInvoice(customerId: string, card: string) {
  const stripe = billingStripe()
  const paymentMethod = await stripe.paymentMethods.attach(card, { customer: customerId })
  const open = await stripe.invoices.list({ customer: customerId, status: 'open', limit: 1 })
  let invoiceId = open.data[0]?.id

  if (!invoiceId) {
    await stripe.invoiceItems.create({ customer: customerId, amount: 4900, currency: 'usd', description: 'DryRun usage' })
    const invoice = await stripe.invoices.create({
      customer: customerId,
      pending_invoice_items_behavior: 'include',
      auto_advance: false,
    })
    await stripe.invoices.finalizeInvoice(invoice.id!)
    invoiceId = invoice.id!
  }

  await stripe.invoices.pay(invoiceId, { payment_method: paymentMethod.id }).catch(() => undefined)
}

export const failDemoPayment = (customerId: string) => chargeDemoInvoice(customerId, 'pm_card_chargeCustomerFail')
export const recoverDemoPayment = (customerId: string) => chargeDemoInvoice(customerId, 'pm_card_visa')
