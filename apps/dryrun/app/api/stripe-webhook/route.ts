import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { activateFromSession } from '@/lib/billing'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { billingStripe, customerOf } from '@/lib/stripe'

const STATUS_BY_EVENT: Partial<Record<Stripe.Event.Type, string>> = {
  'invoice.paid': 'active',
  'invoice.payment_failed': 'locked',
  'customer.subscription.deleted': 'canceled',
}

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

  try {
    if (event.type === 'checkout.session.completed') await activateFromSession(event.data.object)

    const status = STATUS_BY_EVENT[event.type]
    if (status) {
      db.prepare('update accounts set status = ? where stripe_customer_id = ?').run(status, customerOf(event.data.object))
    }
  } catch (error) {
    db.prepare('delete from processed_events where event_id = ?').run(event.id)
    return NextResponse.json({ error: (error as Error).message }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}
