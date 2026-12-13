import type Stripe from 'stripe'
import { db } from './db'
import { env } from './env'
import { customerOf, targetStripe } from './stripe'

type Rule = { mode: 'none' | 'duplicate' | 'reorder'; target_url: string }

const SUBSCRIPTION_EVENTS = ['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted']

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function log(customerId: string, event: Stripe.Event, action: string) {
  db.prepare('insert into chaos_log (customer_id, event_id, type, action) values (?, ?, ?, ?)').run(
    customerId,
    event.id,
    event.type,
    action
  )
}

async function deliver(targetUrl: string, payload: string) {
  const signature = targetStripe().webhooks.generateTestHeaderString({ payload, secret: env('TARGET_WEBHOOK_SECRET') })
  const response = await fetch(`${targetUrl}/api/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'stripe-signature': signature },
    body: payload,
  })
  return response.status
}

export async function forward(payload: string, signature: string) {
  const event = targetStripe().webhooks.constructEvent(payload, signature, env('CHAOS_LISTEN_SECRET'))
  const customerId = customerOf(event.data.object)
  const rule = customerId
    ? (db.prepare('select mode, target_url from chaos_rules where customer_id = ?').get(customerId) as Rule | undefined)
    : undefined
  if (!customerId || !rule) return
  const targetUrl = rule.target_url

  if (rule.mode === 'duplicate') {
    const [a, b] = await Promise.all([deliver(targetUrl, payload), deliver(targetUrl, payload)])
    log(customerId, event, `sent twice at once (${a}, ${b})`)
    return
  }

  if (rule.mode === 'reorder' && SUBSCRIPTION_EVENTS.includes(event.type)) {
    const previous = db.prepare('select payload from chaos_last_sub_event where customer_id = ?').get(customerId) as
      | { payload: string }
      | undefined
    db.prepare('insert or replace into chaos_last_sub_event (customer_id, payload) values (?, ?)').run(customerId, payload)
    log(customerId, event, `delivered (${await deliver(targetUrl, payload)})`)
    if (previous) {
      await sleep(500)
      const stale = JSON.parse(previous.payload) as Stripe.Event
      log(customerId, stale, `replayed after newer ${event.id} (${await deliver(targetUrl, previous.payload)})`)
    }
    return
  }

  log(customerId, event, `delivered (${await deliver(targetUrl, payload)})`)
}
