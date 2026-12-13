import { NextResponse } from 'next/server'
import { currentAccount } from '@/lib/account'
import { env } from '@/lib/env'
import { measureMrr, recordMrr } from '@/lib/revenue'

export async function POST(request: Request) {
  const account = await currentAccount()
  if (!account?.stripe_customer_id) {
    return NextResponse.json({ error: 'Activate your workspace first.' }, { status: 402 })
  }

  const { key, sample } = (await request.json()) as { key?: string; sample?: boolean }
  if (!sample && !key?.trim().startsWith('rk_')) {
    return NextResponse.json({ error: 'Paste a restricted key. It starts with rk_live_ or rk_test_.' }, { status: 400 })
  }

  try {
    const mrr = await measureMrr(sample ? env('TARGET_STRIPE_SECRET_KEY') : key!.trim())
    await recordMrr(account, mrr)
    return NextResponse.json(mrr)
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 })
  }
}
