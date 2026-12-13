import { NextResponse } from 'next/server'
import { hasAccess } from '@/lib/billing'
import { db, type User } from '@/lib/db'

export async function GET(request: Request) {
  const customerId = new URL(request.url).searchParams.get('customer')
  const user = db.prepare('select * from users where customer_id = ?').get(customerId) as User | undefined
  const status = user?.status ?? 'unknown'
  return NextResponse.json({ hasAccess: hasAccess(status), status, credits: user?.credits ?? 0 })
}
