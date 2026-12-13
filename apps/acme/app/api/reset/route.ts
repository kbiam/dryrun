import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export async function POST() {
  db.exec('delete from users; delete from webhook_events; delete from event_log;')
  return NextResponse.json({ ok: true })
}
