import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { handleEvent, stripe } from '@/lib/billing'

export async function POST(request: Request) {
  const payload = await request.text()
  let event: Stripe.Event
  try {
    event = stripe().webhooks.constructEvent(payload, request.headers.get('stripe-signature') ?? '', process.env.ACME_WEBHOOK_SECRET!)
  } catch {
    return NextResponse.json({ error: 'Bad signature' }, { status: 400 })
  }

  await handleEvent(event)
  return NextResponse.json({ received: true })
}
