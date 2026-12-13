import Stripe from 'stripe'
import { env } from './env'

export const targetStripe = () => new Stripe(env('TARGET_STRIPE_SECRET_KEY'))
export const billingStripe = () => new Stripe(env('DRYRUN_STRIPE_SECRET_KEY'))

export function customerOf(object: unknown): string | undefined {
  const o = object as { object?: string; id?: string; customer?: string | { id: string } | null }
  if (o?.object === 'customer') return o.id
  if (typeof o?.customer === 'string') return o.customer
  return o?.customer?.id
}
