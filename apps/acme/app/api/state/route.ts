import { NextResponse } from 'next/server'
import { hasAccess } from '@/lib/billing'
import { db, getMode, type User } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const users = (db.prepare('select * from users order by rowid desc limit 20').all() as User[]).map((u) => ({
    ...u,
    hasAccess: hasAccess(u.status),
  }))
  const events = db.prepare('select * from event_log order by id desc limit 30').all()
  return NextResponse.json({ mode: getMode(), users, events, dryrunUrl: process.env.DRYRUN_URL ?? 'http://localhost:3000' })
}
