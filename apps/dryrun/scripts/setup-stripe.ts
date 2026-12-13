import Stripe from 'stripe'
import { env } from '../lib/env'

async function priceByLookup(stripe: Stripe, lookupKey: string, create: () => Promise<Stripe.Price>) {
  const existing = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 })
  return existing.data[0] ?? create()
}

async function setupTarget() {
  const stripe = new Stripe(env('TARGET_STRIPE_SECRET_KEY'))
  const price = await priceByLookup(stripe, 'acme_pro_monthly', async () =>
    stripe.prices.create({
      lookup_key: 'acme_pro_monthly',
      currency: 'usd',
      unit_amount: 2000,
      recurring: { interval: 'month' },
      product_data: { name: 'Acme Pro' },
    })
  )
  return { TARGET_PRICE_ID: price.id }
}

async function setupDryRun() {
  const stripe = new Stripe(env('DRYRUN_STRIPE_SECRET_KEY'))
  const eventName = process.env.DRYRUN_METER_EVENT ?? 'simulated_customer_months'

  const meters = await stripe.billing.meters.list({ status: 'active', limit: 100 })
  const meter =
    meters.data.find((m) => m.event_name === eventName) ??
    (await stripe.billing.meters.create({
      display_name: 'Simulated customer-months',
      event_name: eventName,
      default_aggregation: { formula: 'sum' },
      customer_mapping: { type: 'by_id', event_payload_key: 'stripe_customer_id' },
      value_settings: { event_payload_key: 'value' },
    }))

  const base = await priceByLookup(stripe, 'dryrun_base_monthly', () =>
    stripe.prices.create({
      lookup_key: 'dryrun_base_monthly',
      product_data: { name: 'DryRun plan' },
      currency: 'usd',
      unit_amount: 4900,
      recurring: { interval: 'month' },
    })
  )

  const metered = await priceByLookup(stripe, 'dryrun_customer_months', () =>
    stripe.prices.create({
      lookup_key: 'dryrun_customer_months',
      product_data: { name: 'DryRun simulated customer-months' },
      currency: 'usd',
      billing_scheme: 'tiered',
      tiers_mode: 'graduated',
      tiers: [
        { up_to: 100, unit_amount: 0 },
        { up_to: 'inf', unit_amount: 5 },
      ],
      recurring: { interval: 'month', usage_type: 'metered', meter: meter.id },
    })
  )

  return { DRYRUN_BASE_PRICE_ID: base.id, DRYRUN_METERED_PRICE_ID: metered.id }
}

async function main() {
  const values = { ...(await setupTarget()), ...(await setupDryRun()) }
  console.log('Add these to apps/dryrun/.env.local:\n')
  for (const [key, value] of Object.entries(values)) console.log(`${key}=${value}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
