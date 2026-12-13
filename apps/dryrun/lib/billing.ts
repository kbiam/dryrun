import { db, type Account } from './db'
import { env } from './env'
import { billingStripe } from './stripe'

export async function reportUsage(accountId: string | null, customerMonths: number) {
  if (!accountId) return
  const account = db.prepare('select * from accounts where id = ?').get(accountId) as Account | undefined
  if (!account?.stripe_customer_id) return
  await billingStripe().billing.meterEvents.create({
    event_name: process.env.DRYRUN_METER_EVENT ?? 'simulated_customer_months',
    payload: { stripe_customer_id: account.stripe_customer_id, value: String(customerMonths) },
  })
}

export async function grantWelcomeCredit(customerId: string) {
  await billingStripe().billing.creditGrants.create({
    customer: customerId,
    name: 'Welcome credit',
    category: 'promotional',
    amount: { type: 'monetary', monetary: { currency: 'usd', value: 2000 } },
    applicability_config: { scope: { price_type: 'metered' } },
  })
}

export async function createCheckout(accountId: string) {
  const appUrl = env('APP_URL')
  return billingStripe().checkout.sessions.create({
    mode: 'subscription',
    client_reference_id: accountId,
    line_items: [{ price: env('DRYRUN_BASE_PRICE_ID'), quantity: 1 }, { price: env('DRYRUN_METERED_PRICE_ID') }],
    success_url: `${appUrl}/dashboard`,
    cancel_url: `${appUrl}/`,
  })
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
