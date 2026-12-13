import { NextResponse } from 'next/server'
import { ACCOUNT_COOKIE } from '@/lib/account'
import { createCheckout } from '@/lib/billing'
import { db } from '@/lib/db'

export async function POST() {
  const id = crypto.randomUUID()
  db.prepare('insert into accounts (id, created_at) values (?, ?)').run(id, Date.now())
  const session = await createCheckout(id)
  const response = NextResponse.redirect(session.url!, 303)
  response.cookies.set(ACCOUNT_COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/' })
  return response
}
