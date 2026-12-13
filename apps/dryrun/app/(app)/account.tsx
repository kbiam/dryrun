'use client'

import { useCallback, useEffect, useState } from 'react'

export type AccountState = {
  status: string
  email: string | null
  canRun: boolean
  hasBilling: boolean
  revenueConnected: boolean
  targetUrl: string
}

export const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  locked: 'Payment failed',
  canceled: 'Canceled',
  pending: 'Not activated',
  none: 'Not activated',
  dev: 'Dev mode',
}

export const money = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 })
export const date = (seconds: number | null) =>
  seconds ? new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''
export const ago = (ms: number) => {
  const minutes = Math.round((Date.now() - ms) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function useAccount(pollMs = 3000) {
  const [account, setAccount] = useState<AccountState>()
  const load = useCallback(() => fetch('/api/account').then((r) => r.json()).then(setAccount), [])

  useEffect(() => {
    load()
    const timer = setInterval(load, pollMs)
    return () => clearInterval(timer)
  }, [load, pollMs])

  return { account, reload: load }
}

export function ActivateCard({ account }: { account: AccountState }) {
  if (account.canRun || account.status === 'dev') return null
  const locked = account.status === 'locked'
  return (
    <div className="card gate">
      <div>
        <h2>{locked ? 'Your last payment failed' : 'Activate your workspace to run tests'}</h2>
        <span className="muted small">
          {locked ? 'Runs are paused until the open invoice is paid. ' : '$49/month plus 0.1% of MRR above $10k, with $20 of credit. '}
          This is a Stripe sandbox: pay with test card <b className="mono">4242 4242 4242 4242</b>, any future date and any
          CVC.
        </span>
      </div>
      <form action={locked ? '/api/portal' : '/api/checkout'} method="post">
        <button className="primary" type="submit">{locked ? 'Update card' : 'Activate'}</button>
      </form>
    </div>
  )
}
