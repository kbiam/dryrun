import { NextResponse } from 'next/server'
import { currentAccount } from '@/lib/account'
import { confirmCheckout } from '@/lib/billing'

export async function POST(request: Request) {
  const { sessionId } = (await request.json()) as { sessionId: string }
  const account = await currentAccount()
  if (!account) return NextResponse.json({ error: 'No account' }, { status: 400 })
  await confirmCheckout(account.id, sessionId)
  return NextResponse.json({ ok: true })
}
