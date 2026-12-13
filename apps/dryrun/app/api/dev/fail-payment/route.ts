import { NextResponse } from 'next/server'
import { currentAccount } from '@/lib/account'
import { failDemoPayment } from '@/lib/billing'

export async function POST() {
  const account = await currentAccount()
  if (!account?.stripe_customer_id) return NextResponse.json({ error: 'No paying account' }, { status: 400 })
  await failDemoPayment(account.stripe_customer_id)
  return NextResponse.json({ ok: true })
}
