import { NextResponse } from 'next/server'
import { currentAccount } from '@/lib/account'
import { db } from '@/lib/db'
import { skipBilling } from '@/lib/env'
import { parseLoose } from '@/lib/spec'

type Row = { id: string; status: string; created_at: number; target_url: string; spec: string; failed: number; broken: number; checks: number }

export async function GET() {
  const account = await currentAccount()
  if (!account && !skipBilling()) return NextResponse.json([])

  const rows = db
    .prepare(
      `select r.id, r.status, r.created_at, r.target_url, r.spec,
              sum(case when s.pass = 0 then 1 else 0 end) as failed,
              count(distinct case when s.pass = 0 then s.scenario end) as broken,
              count(s.id) as checks
       from runs r left join results s on s.run_id = r.id
       where r.account_id is ? or ?
       group by r.id order by r.created_at desc limit 20`
    )
    .all(account?.id ?? null, skipBilling() ? 1 : 0) as Row[]

  return NextResponse.json(
    rows.map(({ spec, ...run }) => {
      const scenarios = parseLoose(spec).scenarios ?? []
      return { ...run, scenarios: scenarios.length, months: scenarios.reduce((sum, s) => sum + (s.months ?? 0), 0) }
    })
  )
}
