import Stripe from 'stripe'
import { db, type Account } from './db'
import { env } from './env'
import { billingStripe } from './stripe'

const MONTHS_PER_INTERVAL: Record<Stripe.Price.Recurring.Interval, number> = { day: 1 / 30, week: 7 / 30, month: 1, year: 12 }
const PAYING = ['active', 'past_due']
const FREE_MRR_CENTS = 1_000_000
const FEE_RATE = 0.001

export const revenueFee = (mrrCents: number) => Math.max(0, mrrCents - FREE_MRR_CENTS) * FEE_RATE

export async function measureMrr(key: string) {
  const stripe = new Stripe(key)
  let cents = 0
  let subscriptions = 0

  try {
    for await (const subscription of stripe.subscriptions.list({ status: 'all', limit: 100 })) {
      if (!PAYING.includes(subscription.status)) continue
      subscriptions++
      for (const item of subscription.items.data) {
        const { unit_amount, recurring } = item.price
        if (unit_amount == null || !recurring || recurring.usage_type === 'metered') continue
        cents += (unit_amount * (item.quantity ?? 1)) / (MONTHS_PER_INTERVAL[recurring.interval] * recurring.interval_count)
      }
      if (subscriptions >= 20_000) break
    }
  } catch (error) {
    if (error instanceof Stripe.errors.StripeAuthenticationError) throw new Error('Stripe did not accept this key.')
    if (error instanceof Stripe.errors.StripePermissionError) throw new Error('This key needs the Subscriptions: Read permission.')
    throw error
  }

  return { cents: Math.round(cents), subscriptions }
}

async function ensureRevenueItem(subscriptionId: string) {
  const stripe = billingStripe()
  const price = env('DRYRUN_MRR_PRICE_ID')
  const items = await stripe.subscriptionItems.list({ subscription: subscriptionId, limit: 20 })
  for (const item of items.data) {
    if (item.price.recurring?.usage_type === 'metered' && item.price.id !== price) {
      await stripe.subscriptionItems.del(item.id, { proration_behavior: 'none' })
    }
  }
  if (!items.data.some((item) => item.price.id === price)) {
    await stripe.subscriptionItems.create({ subscription: subscriptionId, price })
  }
}

export async function recordMrr(account: Account, mrr: { cents: number; subscriptions: number }) {
  db.prepare('update accounts set mrr_cents = ?, mrr_subscriptions = ?, mrr_measured_at = ? where id = ?').run(
    mrr.cents,
    mrr.subscriptions,
    Date.now(),
    account.id
  )
  if (account.subscription_id) await ensureRevenueItem(account.subscription_id)
  await billingStripe().billing.meterEvents.create({
    event_name: process.env.DRYRUN_MRR_METER_EVENT ?? 'protected_mrr',
    payload: { stripe_customer_id: account.stripe_customer_id!, value: String(Math.floor(mrr.cents / 100)) },
  })
}
