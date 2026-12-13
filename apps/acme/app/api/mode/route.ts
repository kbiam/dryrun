import { NextResponse } from 'next/server'
import { syncLaunchCode } from '@/lib/coupon'
import { setMode, type Mode } from '@/lib/db'

export async function POST(request: Request) {
  const { mode } = (await request.json()) as { mode: Mode }
  if (mode !== 'buggy' && mode !== 'fixed') return NextResponse.json({ error: 'Unknown mode' }, { status: 400 })
  await syncLaunchCode(mode)
  setMode(mode)
  return NextResponse.json({ mode })
}
