import { NextResponse } from 'next/server'
import { canRun, currentAccount } from '@/lib/account'
import { skipBilling } from '@/lib/env'

export async function GET() {
  const account = await currentAccount()
  return NextResponse.json({
    status: skipBilling() ? 'dev' : account?.status ?? 'none',
    email: account?.email ?? null,
    canRun: canRun(account),
    hasBilling: Boolean(account?.stripe_customer_id),
    revenueConnected: Boolean(account?.mrr_measured_at),
    targetUrl: process.env.TARGET_APP_URL ?? 'http://localhost:3001',
  })
}
