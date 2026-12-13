import type Stripe from 'stripe'
import { db } from './db'
import { env } from './env'
import { customerOf, targetStripe } from './stripe'
import { scenarioOf, trace } from './trace'

type Rule = { mode: 'none' | 'duplicate' | 'reorder'; target_url: string }

const SUBSCRIPTION_EVENTS = ['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted']

const TRACED_EVENTS = [...SUBSCRIPTION_EVENTS, 'invoice.paid', 'invoice.payment_failed']

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const money = (cents: number) => `$${(cents / 100).toFixed(2)}`

function describe(event: Stripe.Event) {
  if (event.type === 'invoice.paid') return `invoice.paid · ${money((event.data.object as Stripe.Invoice).amount_paid)}`
  if (event.type === 'invoice.payment_failed') return `invoice.payment_failed · ${money((event.data.object as Stripe.Invoice).amount_due)}`
  if (SUBSCRIPTION_EVENTS.includes(event.type)) return `${event.type} · ${(event.data.object as Stripe.Subscription).status}`
  return event.type
}

function storyFor(customerId: string, event: Stripe.Event) {
  const where = TRACED_EVENTS.includes(event.type) ? scenarioOf(customerId) : undefined
  return {
    stripe: () => where && trace(where.run_id, where.scenario, 'stripe', describe(event), { detail: event.id }),
    dryrun: (text: string, detail?: string) => where && trace(where.run_id, where.scenario, 'dryrun', text, { detail, tone: 'warn' }),
    app: (...statuses: number[]) =>
      where &&
      trace(where.run_id, where.scenario, 'app', `Your app answered ${statuses.join(' and ')}`, {
        tone: statuses.every((s) => s < 300) ? 'ok' : 'bad',
      }),
  }
}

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
  const story = storyFor(customerId, event)
  story.stripe()

  if (rule.mode === 'duplicate') {
    story.dryrun('Sent it twice at the same moment, like a Stripe retry', event.id)
    const [a, b] = await Promise.all([deliver(targetUrl, payload), deliver(targetUrl, payload)])
    log(customerId, event, `sent twice at once (${a}, ${b})`)
    story.app(a, b)
    return
  }

  if (rule.mode === 'reorder' && SUBSCRIPTION_EVENTS.includes(event.type)) {
    const previous = db.prepare('select payload from chaos_last_sub_event where customer_id = ?').get(customerId) as
      | { payload: string }
      | undefined
    db.prepare('insert or replace into chaos_last_sub_event (customer_id, payload) values (?, ?)').run(customerId, payload)
    const status = await deliver(targetUrl, payload)
    log(customerId, event, `delivered (${status})`)
    story.app(status)
    if (previous) {
      await sleep(500)
      const stale = JSON.parse(previous.payload) as Stripe.Event
      story.dryrun(`Replayed the older ${describe(stale)} after it`, `${stale.id} arrives after ${event.id}`)
      const staleStatus = await deliver(targetUrl, previous.payload)
      log(customerId, stale, `replayed after newer ${event.id} (${staleStatus})`)
      story.app(staleStatus)
    }
    return
  }

  const status = await deliver(targetUrl, payload)
  log(customerId, event, `delivered (${status})`)
  story.app(status)
}
