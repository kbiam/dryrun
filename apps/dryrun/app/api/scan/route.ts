import { NextResponse } from 'next/server'
import { scanAccount } from '@/lib/scan'
import { parseLoose, toYaml } from '@/lib/spec'

export async function POST(request: Request) {
  const { current } = (await request.json()) as { current: string }
  try {
    const { spec, notes } = await scanAccount(parseLoose(current))
    return NextResponse.json({ yaml: toYaml(spec), notes })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 502 })
  }
}
