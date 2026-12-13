import type { Scenario, Spec } from './spec'

export type Expected = {
  status: string
  hasAccess: boolean
  credits: number
  paidInvoices: number
  latestInvoiceAmount: number
}

export function expectedAt(spec: Spec, scenario: Scenario, step: number): Expected {
  const access = (status: string) => spec.access[status] ?? false

  if (step === 0) {
    return { status: 'trialing', hasAccess: access('trialing'), credits: 0, paidInvoices: 0, latestInvoiceAmount: 0 }
  }

  if (scenario.card === 'fails') {
    return { status: 'past_due', hasAccess: access('past_due'), credits: 0, paidInvoices: 0, latestInvoiceAmount: spec.plan.amount }
  }

  return {
    status: 'active',
    hasAccess: access('active'),
    credits: spec.credits_per_paid_invoice * step,
    paidInvoices: step,
    latestInvoiceAmount: spec.plan.amount,
  }
}
