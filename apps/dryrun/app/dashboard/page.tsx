'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { DEFAULT_SPEC } from '@/lib/spec'

type AccountState = { status: string; canRun: boolean; hasBilling: boolean }

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  locked: 'Payment failed',
  pending: 'Awaiting payment',
  none: 'No plan',
  dev: 'Dev mode',
}

export default function Dashboard() {
  const router = useRouter()
  const [account, setAccount] = useState<AccountState>()
  const [targetUrl, setTargetUrl] = useState('http://localhost:3001')
  const [spec, setSpec] = useState(DEFAULT_SPEC)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const load = () => fetch('/api/account').then((r) => r.json()).then(setAccount)
    load()
    const timer = setInterval(load, 2000)
    return () => clearInterval(timer)
  }, [])

  async function run() {
    setBusy(true)
    setError('')
    const response = await fetch('/api/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ spec, targetUrl }),
    })
    const body = await response.json()
    setBusy(false)
    if (!response.ok) return setError(body.error)
    router.push(`/runs/${body.id}`)
  }

  const demo = (path: string) => fetch(path, { method: 'POST' })

  return (
    <>
      <div className="row spread" style={{ marginTop: 24 }}>
        <div>
          <h2>New run</h2>
          <span className="muted">Point DryRun at your app and describe what billing should do.</span>
        </div>
        {account && (
          <div className="row">
            <span className={`pill ${account.status}`}>{STATUS_LABEL[account.status] ?? account.status}</span>
            {account.hasBilling && (
              <>
                <button className="secondary" onClick={() => demo('/api/dev/fail-payment')}>Fail a payment</button>
                <button className="secondary" onClick={() => demo('/api/dev/recover')}>Pay with good card</button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <label htmlFor="target">App URL</label>
        <input id="target" value={targetUrl} onChange={(e) => setTargetUrl(e.target.value)} />

        <label htmlFor="spec">Billing promise</label>
        <textarea id="spec" value={spec} onChange={(e) => setSpec(e.target.value)} spellCheck={false} />

        {error && <p className="error">{error}</p>}

        <div className="row" style={{ marginTop: 16 }}>
          <button onClick={run} disabled={busy || !account?.canRun}>{busy ? 'Starting…' : 'Run tests'}</button>
          {account && !account.canRun && <span className="muted">Billing is not active, so runs are locked.</span>}
        </div>
      </div>
    </>
  )
}
