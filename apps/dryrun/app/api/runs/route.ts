import { NextResponse } from 'next/server'
import { currentAccount } from '@/lib/account'
import { db } from '@/lib/db'
import { skipBilling } from '@/lib/env'

export async function GET() {
  const account = await currentAccount()
  if (!account && !skipBilling()) return NextResponse.json([])

  const runs = db
    .prepare(
      `select r.id, r.status, r.created_at,
              sum(case when s.pass = 0 then 1 else 0 end) as failed,
              count(s.id) as checks
       from runs r left join results s on s.run_id = r.id
       where r.account_id is ? or ?
       group by r.id order by r.created_at desc limit 8`
    )
    .all(account?.id ?? null, skipBilling() ? 1 : 0)
  return NextResponse.json(runs)
}
