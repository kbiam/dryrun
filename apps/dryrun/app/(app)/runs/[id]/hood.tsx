'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Scenario } from '@/lib/spec'
import type { TraceRow } from '@/lib/trace'

const ACTOR = { clock: 'Clock', stripe: 'Stripe', dryrun: 'DryRun', app: 'Your app', check: 'Check' }
const CHAOS = { none: 'Passes webhooks through', duplicate: 'Duplicates every webhook', reorder: 'Replays stale events late' }
const REPLAY_MS = 650

const day = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

function useTrace(runId: string, live: boolean) {
  const [rows, setRows] = useState<TraceRow[]>([])
  const last = useRef(0)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let stopped = false
    const load = async () => {
      const next = (await fetch(`/api/runs/${runId}/trace?after=${last.current}`).then((r) => r.json())) as TraceRow[]
      if (next.length) {
        last.current = Math.max(last.current, next[next.length - 1].id)
        setRows((current) => {
          const seen = new Set(current.map((r) => r.id))
          return [...current, ...next.filter((r) => !seen.has(r.id))]
        })
      }
      if (live && !stopped) timer = setTimeout(load, 1000)
    }
    load()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [runId, live])

  return rows
}

function Flow({ scenario, rows, host }: { scenario: Scenario; rows: TraceRow[]; host: string }) {
  const latest = rows[rows.length - 1]
  const clock = [...rows].reverse().find((r) => r.sim_time)
  const pulse = latest ? `${latest.actor} ${latest.tone ?? ''} ${latest.text.startsWith('Sent it twice') ? 'twice' : ''}` : ''

  return (
    <div className={`flow ${pulse}`} key={latest?.id}>
      <div className="flow-node n-stripe">
        <b>Stripe</b>
        <span>{clock?.sim_time ? `Test clock · ${day(clock.sim_time)}` : 'Test clock'}</span>
      </div>
      <div className="flow-wire w1"><i /></div>
      <div className="flow-node n-dryrun">
        <b>DryRun</b>
        <span>{CHAOS[scenario.chaos]}</span>
      </div>
      <div className="flow-wire w2"><i /><i /></div>
      <div className="flow-node n-app">
        <b>Your app</b>
        <span>{host}</span>
      </div>
    </div>
  )
}

export function UnderTheHood({
  runId,
  scenarios,
  live,
  host,
}: {
  runId: string
  scenarios: Scenario[]
  live: boolean
  host: string
}) {
  const rows = useTrace(runId, live)
  const [selected, setSelected] = useState(scenarios[0]?.name)
  const [shown, setShown] = useState<number>()
  const feed = useRef<HTMLDivElement>(null)

  const byScenario = useMemo(() => {
    const map = new Map<string, TraceRow[]>()
    for (const row of rows) map.set(row.scenario, [...(map.get(row.scenario) ?? []), row])
    return map
  }, [rows])

  const scenario = scenarios.find((s) => s.name === selected) ?? scenarios[0]
  const all = byScenario.get(scenario?.name) ?? []
  const visible = shown === undefined ? all : all.slice(0, shown)
  const replaying = shown !== undefined && shown < all.length

  useEffect(() => {
    if (!replaying) return
    const timer = setTimeout(() => setShown((n) => (n ?? 0) + 1), REPLAY_MS)
    return () => clearTimeout(timer)
  }, [replaying, shown])

  useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: 'smooth' })
  }, [visible.length, selected])

  if (!scenario) return null

  return (
    <div className="card hood">
      <div className="row spread">
        <div>
          <h2>Under the hood</h2>
          <span className="muted small">Every clock jump, webhook and check, in the order it happened.</span>
        </div>
        {live ? (
          <span className="pill running">Live</span>
        ) : (
          all.length > 0 && (
            <button className="secondary" onClick={() => setShown(replaying ? undefined : 0)}>
              {replaying ? 'Skip to end' : 'Replay'}
            </button>
          )
        )}
      </div>

      <div className="tabs">
        {scenarios.map((s) => {
          const own = byScenario.get(s.name) ?? []
          const state = own.some((r) => r.actor === 'check' && r.tone === 'bad') ? 'fail' : own.length ? 'pass' : ''
          return (
            <button
              key={s.name}
              className={`tab ${s.name === scenario.name ? 'on' : ''}`}
              onClick={() => {
                setSelected(s.name)
                setShown(undefined)
              }}
            >
              <span className={`dot ${state}`} />
              {s.name}
            </button>
          )
        })}
      </div>

      <Flow scenario={scenario} rows={visible} host={host} />

      <div className="feed" ref={feed}>
        {visible.length === 0 && (
          <p className="muted small" style={{ padding: 16 }}>
            {live ? 'Waiting for the first event…' : 'No trace was recorded for this run.'}
          </p>
        )}
        {visible.map((row) =>
          row.actor === 'clock' ? (
            <div className="ev-clock" key={row.id}>
              <span>⏩ {row.text}</span>
              {row.detail && <span className="muted">{row.detail}</span>}
            </div>
          ) : (
            <div className={`ev ${row.actor} ${row.tone ?? ''}`} key={row.id}>
              <span className="actor">{ACTOR[row.actor]}</span>
              <span className={row.actor === 'stripe' ? 'mono' : ''}>{row.text}</span>
              <span className="muted mono small">{row.detail}</span>
            </div>
          )
        )}
      </div>
    </div>
  )
}
