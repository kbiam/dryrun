import YAML from 'yaml'

export type Chaos = 'none' | 'duplicate' | 'reorder'

export type Scenario = {
  name: string
  card: 'ok' | 'fails'
  months: number
  chaos: Chaos
  coupon?: boolean
}

export type Coupon = { code: string; percent_off: number; months: number }

export type Spec = {
  plan: { price_id?: string; amount: number; currency: string; trial_days: number }
  coupon?: Coupon
  credits_per_paid_invoice: number
  access: Record<string, boolean>
  scenarios: Scenario[]
}

export const DEFAULT_SCENARIOS: Scenario[] = [
  { name: 'Happy path', card: 'ok', months: 3, chaos: 'none' },
  { name: 'Stripe retries a webhook', card: 'ok', months: 2, chaos: 'duplicate' },
  { name: 'Events arrive out of order', card: 'ok', months: 1, chaos: 'reorder' },
  { name: 'Card fails at renewal', card: 'fails', months: 1, chaos: 'none' },
]

export const DEFAULT_SPEC = `plan:
  amount: 2000          # $20.00 a month, in cents
  currency: usd
  trial_days: 14

coupon:
  code: LAUNCH50
  percent_off: 50
  months: 3

credits_per_paid_invoice: 100

access:                 # who should be able to use the app
  trialing: true
  active: true
  past_due: false
  canceled: false

scenarios:
  - name: Happy path
    card: ok
    months: 3
    chaos: none
  - name: LAUNCH50 coupon
    card: ok
    months: 4
    chaos: none
    coupon: true
  - name: Stripe retries a webhook
    card: ok
    months: 2
    chaos: duplicate
  - name: Events arrive out of order
    card: ok
    months: 1
    chaos: reorder
  - name: Card fails at renewal
    card: fails
    months: 1
    chaos: none
`

export function toYaml(spec: Partial<Spec>) {
  return YAML.stringify(spec)
}

export function parseLoose(text: string): Partial<Spec> {
  try {
    return (YAML.parse(text) as Partial<Spec>) ?? {}
  } catch {
    return {}
  }
}

export function parseSpec(text: string): Spec {
  const spec = YAML.parse(text) as Spec
  const errors: string[] = []
  if (!Number.isInteger(spec?.plan?.amount)) errors.push('plan.amount must be an integer in cents')
  if (!spec?.plan?.currency) errors.push('plan.currency is required')
  if (!(spec?.plan?.trial_days >= 1)) errors.push('plan.trial_days must be at least 1')
  if (!Number.isInteger(spec?.credits_per_paid_invoice)) errors.push('credits_per_paid_invoice must be an integer')
  if (!spec?.access) errors.push('access is required')
  if (spec?.coupon) {
    const { code, percent_off, months } = spec.coupon
    if (!code || !(percent_off > 0 && percent_off <= 100) || !(months >= 1)) {
      errors.push('coupon needs a code, percent_off between 1 and 100, and months of at least 1')
    }
  }
  if (!Array.isArray(spec?.scenarios) || spec.scenarios.length === 0) errors.push('add at least one scenario')
  for (const s of spec?.scenarios ?? []) {
    if (!s.name) errors.push('every scenario needs a name')
    if (!['ok', 'fails'].includes(s.card)) errors.push(`${s.name}: card must be ok or fails`)
    if (!['none', 'duplicate', 'reorder'].includes(s.chaos)) errors.push(`${s.name}: chaos must be none, duplicate or reorder`)
    if (!(s.months >= 1 && s.months <= 12)) errors.push(`${s.name}: months must be 1 to 12`)
    if (s.card === 'fails' && s.months > 1) errors.push(`${s.name}: failing-card scenarios run for 1 month`)
    if (s.coupon && !spec.coupon) errors.push(`${s.name}: uses a coupon but the promise has no coupon`)
  }
  if (errors.length) throw new Error(errors.join('\n'))
  return spec
}
