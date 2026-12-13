import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { grantWelcomeCredit } from '@/lib/billing'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { billingStripe, customerOf } from '@/lib/stripe'

export async function POST(request: Request) {
  const payload = await request.text()
  let event: Stripe.Event
  try {
    event = billingStripe().webhooks.constructEvent(payload, request.headers.get('stripe-signature') ?? '', env('DRYRUN_WEBHOOK_SECRET'))
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 })
  }

  const firstDelivery = db.prepare('insert or ignore into processed_events (event_id) values (?)').run(event.id).changes === 1
  if (!firstDelivery) return NextResponse.json({ received: true, duplicate: true })

  const setStatus = (status: string) =>
    db.prepare('update accounts set status = ? where stripe_customer_id = ?').run(status, customerOf(event.data.object))

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object
      const customerId = customerOf(session)!
      db.prepare(
        "update accounts set stripe_customer_id = ?, subscription_id = ?, status = 'active' where id = ?"
      ).run(customerId, session.subscription as string, session.client_reference_id)
      await grantWelcomeCredit(customerId).catch((error) => console.error('credit grant failed', error))
      break
    }
    case 'invoice.paid':
      setStatus('active')
      break
    case 'invoice.payment_failed':
      setStatus('locked')
      break
  }

  return NextResponse.json({ received: true })
}
