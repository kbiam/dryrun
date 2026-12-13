import { NextResponse } from 'next/server'
import { currentAccount } from '@/lib/account'
import { billingOverview } from '@/lib/billing'

export async function GET() {
  const account = await currentAccount()
  if (!account?.stripe_customer_id) return NextResponse.json(null)
  return NextResponse.json(await billingOverview(account))
}
