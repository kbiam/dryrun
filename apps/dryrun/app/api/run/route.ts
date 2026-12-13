import { NextResponse } from 'next/server'
import { canRun, currentAccount } from '@/lib/account'
import { db } from '@/lib/db'
import { parseSpec } from '@/lib/spec'

export async function POST(request: Request) {
  const { spec, targetUrl } = (await request.json()) as { spec: string; targetUrl: string }
  const account = await currentAccount()

  if (!canRun(account)) {
    return NextResponse.json({ error: 'Your DryRun account is not active. Pay the open invoice to run tests.' }, { status: 402 })
  }

  try {
    parseSpec(spec)
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 })
  }

  const id = crypto.randomUUID().slice(0, 8)
  db.prepare('insert into runs (id, account_id, target_url, spec, created_at) values (?, ?, ?, ?, ?)').run(
    id,
    account?.id ?? null,
    targetUrl.replace(/\/$/, ''),
    spec,
    Date.now()
  )
  return NextResponse.json({ id })
}
