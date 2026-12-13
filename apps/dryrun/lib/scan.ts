import type Stripe from 'stripe'
import { DEFAULT_SCENARIOS, type Scenario, type Spec } from './spec'
import { targetStripe } from './stripe'

const money = (cents: number, currency: string) => `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`

function couponDuration(coupon: Stripe.Coupon) {
  if (coupon.duration === 'repeating') return `${coupon.duration_in_months} months`
  return coupon.duration === 'forever' ? 'forever' : 'first invoice only'
}

export async function scanAccount(promise: Partial<Spec>) {
  const stripe = targetStripe()
  const notes: string[] = []

  const prices = await stripe.prices.list({ active: true, type: 'recurring', limit: 100 })
  const monthly = prices.data.filter((p) => p.recurring?.interval === 'month' && p.recurring.usage_type === 'licensed')
  if (monthly.length === 0) throw new Error('No active monthly price found in Stripe')

  const wanted = promise.plan?.amount
  const price = monthly.find((p) => p.unit_amount === wanted) ?? monthly[0]
  notes.push(`Using price ${price.id}: ${money(price.unit_amount ?? 0, price.currency)} a month (${monthly.length} monthly price(s) found).`)
  if (wanted !== undefined && price.unit_amount !== wanted) {
    notes.push(`Mismatch: your promise says ${money(wanted, price.currency)}, Stripe charges ${money(price.unit_amount ?? 0, price.currency)}.`)
  }

  const plan = {
    price_id: price.id,
    amount: wanted ?? price.unit_amount ?? 0,
    currency: promise.plan?.currency ?? price.currency,
    trial_days: promise.plan?.trial_days ?? price.recurring?.trial_period_days ?? 14,
  }

  const scenarios: Scenario[] = [...DEFAULT_SCENARIOS]
  if (promise.coupon) {
    const codes = await stripe.promotionCodes.list({ code: promise.coupon.code, active: true, limit: 1 })
    const code = codes.data[0]
    if (!code) {
      notes.push(`Coupon ${promise.coupon.code} is in your promise but not active in Stripe.`)
    } else {
      const coupon = code.coupon
      notes.push(`Found ${promise.coupon.code} in Stripe: ${coupon.percent_off ?? 0}% off, ${couponDuration(coupon)}.`)
      if (coupon.duration !== 'repeating' || coupon.duration_in_months !== promise.coupon.months) {
        notes.push(`Mismatch: your promise says ${promise.coupon.months} months, Stripe says ${couponDuration(coupon)}.`)
      }
      scenarios.splice(1, 0, {
        name: `${promise.coupon.code} coupon`,
        card: 'ok',
        months: promise.coupon.months + 1,
        chaos: 'none',
        coupon: true,
      })
    }
  }

  notes.push(`Built ${scenarios.length} scenarios.`)
  return { spec: { ...promise, plan, scenarios }, notes }
}
