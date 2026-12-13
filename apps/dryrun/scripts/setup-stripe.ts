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
  const coupons: Stripe.CouponCreateParams[] = [
    { id: 'launch50_forever', name: 'Launch 50% (forever)', percent_off: 50, duration: 'forever' },
    { id: 'launch50_3_months', name: 'Launch 50% (3 months)', percent_off: 50, duration: 'repeating', duration_in_months: 3 },
  ]
  for (const coupon of coupons) {
    await stripe.coupons.retrieve(coupon.id!).catch(() => stripe.coupons.create(coupon))
  }
  const launch = await stripe.promotionCodes.list({ code: 'LAUNCH50', active: true, limit: 1 })
  if (!launch.data[0]) await stripe.promotionCodes.create({ coupon: 'launch50_forever', code: 'LAUNCH50' })

  return { TARGET_PRICE_ID: price.id }
}

async function setupDryRun() {
  const stripe = new Stripe(env('DRYRUN_STRIPE_SECRET_KEY'))
  const eventName = process.env.DRYRUN_MRR_METER_EVENT ?? 'protected_mrr'

  const meters = await stripe.billing.meters.list({ status: 'active', limit: 100 })
  const meter =
    meters.data.find((m) => m.event_name === eventName) ??
    (await stripe.billing.meters.create({
      display_name: 'Protected MRR (USD)',
      event_name: eventName,
      default_aggregation: { formula: 'last' },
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

  const revenue = await priceByLookup(stripe, 'dryrun_mrr_fee', () =>
    stripe.prices.create({
      lookup_key: 'dryrun_mrr_fee',
      product_data: { name: 'DryRun revenue fee (0.1% of MRR above $10k)' },
      currency: 'usd',
      billing_scheme: 'tiered',
      tiers_mode: 'graduated',
      tiers: [
        { up_to: 10000, unit_amount: 0 },
        { up_to: 'inf', unit_amount_decimal: '0.1' },
      ],
      recurring: { interval: 'month', usage_type: 'metered', meter: meter.id },
    })
  )

  return { DRYRUN_BASE_PRICE_ID: base.id, DRYRUN_MRR_PRICE_ID: revenue.id }
}

async function setupPortal() {
  const stripe = new Stripe(env('DRYRUN_STRIPE_SECRET_KEY'))
  const existing = await stripe.billingPortal.configurations.list({ active: true, limit: 100 })
  const saved = existing.data.find((c) => c.business_profile.headline === 'DryRun billing')
  if (saved) return { DRYRUN_PORTAL_CONFIG_ID: saved.id }
  const configuration = await stripe.billingPortal.configurations.create({
    business_profile: { headline: 'DryRun billing' },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
    },
  })
  return { DRYRUN_PORTAL_CONFIG_ID: configuration.id }
}

async function ensureEndpoint(stripe: Stripe, url: string, events: Stripe.WebhookEndpointCreateParams.EnabledEvent[]) {
  const existing = await stripe.webhookEndpoints.list({ limit: 100 })
  if (existing.data.some((e) => e.url === url)) return 'already exists, keep the secret you saved'
  const endpoint = await stripe.webhookEndpoints.create({ url, enabled_events: events })
  return endpoint.secret!
}

async function setupWebhooks() {
  const appUrl = env('APP_URL')
  if (appUrl.includes('localhost')) return {}
  return {
    CHAOS_LISTEN_SECRET: await ensureEndpoint(new Stripe(env('TARGET_STRIPE_SECRET_KEY')), `${appUrl}/api/chaos`, ['*']),
    DRYRUN_WEBHOOK_SECRET: await ensureEndpoint(new Stripe(env('DRYRUN_STRIPE_SECRET_KEY')), `${appUrl}/api/stripe-webhook`, [
      'checkout.session.completed',
      'invoice.paid',
      'invoice.payment_failed',
      'customer.subscription.deleted',
    ]),
  }
}

async function main() {
  const values = {
    ...(await setupTarget()),
    ...(await setupDryRun()),
    ...(await setupPortal()),
    ...(await setupWebhooks()),
  }
  console.log('Add these to apps/dryrun/.env.local:\n')
  for (const [key, value] of Object.entries(values)) console.log(`${key}=${value}`)
}

main().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
