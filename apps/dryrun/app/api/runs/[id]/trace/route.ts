import { NextResponse } from 'next/server'
import { traceSince } from '@/lib/trace'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const after = Number(new URL(request.url).searchParams.get('after') ?? 0)
  return NextResponse.json(traceSince(id, after))
}
