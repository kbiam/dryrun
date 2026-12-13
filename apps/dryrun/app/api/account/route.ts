import { NextResponse } from 'next/server'
import { canRun, currentAccount } from '@/lib/account'
import { skipBilling } from '@/lib/env'

export async function GET() {
  const account = await currentAccount()
  return NextResponse.json({
    status: skipBilling() ? 'dev' : account?.status ?? 'none',
    canRun: canRun(account),
    hasBilling: Boolean(account?.stripe_customer_id),
  })
}
