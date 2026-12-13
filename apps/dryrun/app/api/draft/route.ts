import { NextResponse } from 'next/server'
import { draftPromise } from '@/lib/draft'
import { DEFAULT_SCENARIOS, parseLoose, toYaml } from '@/lib/spec'

export async function POST(request: Request) {
  const { source, current } = (await request.json()) as { source: string; current: string }
  if (!source?.trim()) return NextResponse.json({ error: 'Paste a pricing page URL or text first' }, { status: 400 })

  try {
    const { promise, notes } = await draftPromise(source)
    const scenarios = (parseLoose(current).scenarios ?? DEFAULT_SCENARIOS).filter((s) => !s.coupon || promise.coupon)
    return NextResponse.json({ yaml: toYaml({ ...promise, scenarios }), notes })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
