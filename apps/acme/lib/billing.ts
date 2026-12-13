import Stripe from 'stripe'
import { db, getMode, type User } from './db'

const CREDITS_PER_INVOICE = Number(process.env.ACME_CREDITS_PER_INVOICE ?? 100)

export const stripe = () => new Stripe(process.env.ACME_STRIPE_SECRET_KEY!)

const SUBSCRIPTION_EVENTS = ['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted']

const idOf = (value: string | { id: string } | null | undefined) => (typeof value === 'string' ? value : value?.id)

function log(event: Stripe.Event, note: string) {
  db.prepare('insert into event_log (event_id, type, note) values (?, ?, ?)').run(event.id, event.type, note)
}

function ensureUser(customerId: string) {
  db.prepare('insert or ignore into users (customer_id) values (?)').run(customerId)
  return db.prepare('select * from users where customer_id = ?').get(customerId) as User
}

function claimEvent(eventId: string) {
  return db.prepare('insert or ignore into webhook_events (event_id) values (?)').run(eventId).changes === 1
}

function applyInvoicePaid(event: Stripe.Event, invoice: Stripe.Invoice) {
  const customerId = idOf(invoice.customer)
  if (!customerId || invoice.amount_paid <= 0) return
  const user = ensureUser(customerId)
  db.prepare('update users set credits = ? where customer_id = ?').run(user.credits + CREDITS_PER_INVOICE, customerId)
  log(event, `+${CREDITS_PER_INVOICE} credits`)
}

function applySubscription(event: Stripe.Event, subscription: Stripe.Subscription, status: string) {
  const customerId = idOf(subscription.customer)!
  ensureUser(customerId)
  db.prepare('update users set status = ?, subscription_id = ? where customer_id = ?').run(status, subscription.id, customerId)
  log(event, `status → ${status}`)
}

export async function handleEvent(event: Stripe.Event) {
  const fixed = getMode() === 'fixed'
  const object = event.data.object
  const isSubscriptionEvent = SUBSCRIPTION_EVENTS.includes(event.type)

  const status = !isSubscriptionEvent
    ? undefined
    : fixed
      ? (await stripe().subscriptions.retrieve((object as Stripe.Subscription).id)).status
      : (object as Stripe.Subscription).status

  db.transaction(() => {
    if (fixed && !claimEvent(event.id)) {
      log(event, 'duplicate ignored')
      return
    }
    if (event.type === 'invoice.paid') applyInvoicePaid(event, object as Stripe.Invoice)
    if (isSubscriptionEvent) applySubscription(event, object as Stripe.Subscription, status!)
  })()
}

export function hasAccess(status: string) {
  return getMode() === 'fixed' ? ['active', 'trialing'].includes(status) : status !== 'canceled' && status !== 'unknown'
}
