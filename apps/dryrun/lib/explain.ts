import type { Scenario } from './spec'

type Explanation = { title: string; body: string; fix?: string }

export function explain(scenario: Scenario, check: string): Explanation {
  if (scenario.chaos === 'duplicate' && check === 'Credits') {
    return {
      title: 'One payment, credited twice',
      body: 'Stripe delivered the same invoice.paid event twice and the app added credits both times.',
      fix: 'Store each event.id with a unique constraint and skip events you have already processed.',
    }
  }
  if (scenario.chaos === 'reorder' && check === 'Status in app') {
    return {
      title: 'A stale event overwrote the status',
      body: 'An older subscription event arrived after a newer one, and the app overwrote the current status with the stale one.',
      fix: 'Re-read the subscription from Stripe when an event arrives instead of trusting the payload order.',
    }
  }
  if (scenario.card === 'fails' && check === 'Has access') {
    return {
      title: 'A failed payment still has access',
      body: 'The card was declined and the subscription is past_due, but the customer can still use the paid product.',
      fix: 'Grant access only for active and trialing subscriptions, or enforce your grace period.',
    }
  }
  if (scenario.coupon && check === 'Invoice amount') {
    return {
      title: 'The discount never ends',
      body: 'The promise says the discount stops, but Stripe keeps applying it.',
      fix: 'Set the coupon duration in Stripe to match the offer, for example repeating for 3 months.',
    }
  }
  return { title: `${check} does not match the promise`, body: 'DryRun expected a different value at this point.' }
}
