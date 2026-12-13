import { NextResponse } from 'next/server'
import { db, type Result, type Run } from '@/lib/db'
import { parseSpec } from '@/lib/spec'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const run = db.prepare('select * from runs where id = ?').get(id) as Run | undefined
  if (!run) return NextResponse.json({ error: 'Run not found' }, { status: 404 })

  const results = db.prepare('select * from results where run_id = ? order by step, id').all(id) as Result[]
  const scenarios = parseSpec(run.spec).scenarios
  return NextResponse.json({ run: { id: run.id, status: run.status, error: run.error, target: run.target_url, spec: run.spec }, scenarios, results })
}
