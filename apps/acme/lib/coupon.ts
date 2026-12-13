import type { Mode } from './db'
import { stripe } from './billing'

export const LAUNCH_CODE = 'LAUNCH50'
export const COUPON_BY_MODE: Record<Mode, string> = { buggy: 'launch50_forever', fixed: 'launch50_3_months' }

export async function syncLaunchCode(mode: Mode) {
  const s = stripe()
  const wanted = COUPON_BY_MODE[mode]
  const active = await s.promotionCodes.list({ code: LAUNCH_CODE, active: true, limit: 10 })
  if (active.data.length === 1 && active.data[0].coupon.id === wanted) return
  for (const code of active.data) await s.promotionCodes.update(code.id, { active: false })
  await s.promotionCodes.create({ coupon: wanted, code: LAUNCH_CODE })
}
