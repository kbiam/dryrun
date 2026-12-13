import { NextResponse } from 'next/server'
import { forward } from '@/lib/chaos'

export async function POST(request: Request) {
  const payload = await request.text()
  try {
    await forward(payload, request.headers.get('stripe-signature') ?? '')
    return NextResponse.json({ received: true })
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 })
  }
}
