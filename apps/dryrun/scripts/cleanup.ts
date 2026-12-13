import Stripe from 'stripe'
import { env } from '../lib/env'

async function main() {
  const stripe = new Stripe(env('TARGET_STRIPE_SECRET_KEY'))
  let deleted = 0
  for await (const clock of stripe.testHelpers.testClocks.list({ limit: 100 })) {
    if (clock.status === 'advancing') continue
    await stripe.testHelpers.testClocks.del(clock.id)
    deleted++
  }
  console.log(`Deleted ${deleted} test clocks and their customers`)
}

main()
