import { NextResponse } from 'next/server'
import { currentAccount } from '@/lib/account'
import { portalUrl } from '@/lib/billing'

export async function POST() {
  const account = await currentAccount()
  if (!account?.stripe_customer_id) return NextResponse.redirect(new URL('/', process.env.APP_URL), 303)
  return NextResponse.redirect(await portalUrl(account), 303)
}
