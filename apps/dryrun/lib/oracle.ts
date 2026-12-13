import type { Scenario, Spec } from './spec'

export type Expected = {
  status: string
  hasAccess: boolean
  credits: number
  paidInvoices: number
  latestInvoiceAmount: number
}

function amountForMonth(spec: Spec, scenario: Scenario, month: number) {
  const coupon = scenario.coupon ? spec.coupon : undefined
  if (!coupon || month > coupon.months) return spec.plan.amount
  return Math.round((spec.plan.amount * (100 - coupon.percent_off)) / 100)
}

export function expectedAt(spec: Spec, scenario: Scenario, step: number): Expected {
  const access = (status: string) => spec.access[status] ?? false

  if (step === 0) {
    return { status: 'trialing', hasAccess: access('trialing'), credits: 0, paidInvoices: 0, latestInvoiceAmount: 0 }
  }

  const amount = amountForMonth(spec, scenario, step)

  if (scenario.card === 'fails') {
    return { status: 'past_due', hasAccess: access('past_due'), credits: 0, paidInvoices: 0, latestInvoiceAmount: amount }
  }

  return {
    status: 'active',
    hasAccess: access('active'),
    credits: spec.credits_per_paid_invoice * step,
    paidInvoices: amount > 0 ? step : 0,
    latestInvoiceAmount: amount,
  }
}
