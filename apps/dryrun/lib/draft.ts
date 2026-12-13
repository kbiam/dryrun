import { env } from './env'
import type { Spec } from './spec'

const PROMPT = `You turn a SaaS pricing page or contract into a billing promise that DryRun will test.
Return only JSON shaped as {"promise": {...}, "notes": ["..."]}.

promise fields:
- plan.amount: the main plan's monthly price in cents, integer
- plan.currency: lowercase ISO currency code
- plan.trial_days: free trial length in days, integer of at least 1. If no trial is stated, use 1 and add a note.
- credits_per_paid_invoice: credits or units the customer gets for each paid month, 0 if none
- access: true or false for each Stripe subscription status: trialing, active, past_due, canceled.
  past_due is true only if the text promises access continues after a failed payment.
  canceled means the subscription has fully ended, so it is false unless access is promised after that.
- coupon: only if the text offers a discount code, as {"code", "percent_off", "months"}

Use only facts stated in the text. Add a short note for every assumption and for any other plans you ignored.`

function pageText(html: string) {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

async function readSource(source: string) {
  if (!/^https?:\/\//.test(source.trim())) return source
  const response = await fetch(source.trim(), { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`Could not read ${source} (HTTP ${response.status})`)
  return pageText(await response.text())
}

export async function draftPromise(source: string) {
  const text = (await readSource(source)).slice(0, 20_000)
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${env('OPENAI_API_KEY')}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env('OPENAI_MODEL'),
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: PROMPT },
        { role: 'user', content: text },
      ],
    }),
  })
  if (!response.ok) throw new Error(`OpenAI error ${response.status}: ${await response.text()}`)

  const body = (await response.json()) as { choices: { message: { content: string } }[] }
  const result = JSON.parse(body.choices[0].message.content) as { promise: Partial<Spec>; notes?: string[] }
  return { promise: result.promise, notes: result.notes ?? [] }
}
