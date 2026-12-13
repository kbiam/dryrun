import { db } from './db'

export type Actor = 'clock' | 'stripe' | 'dryrun' | 'app' | 'check'
export type Tone = 'ok' | 'bad' | 'warn'

export type TraceRow = {
  id: number
  scenario: string
  created_at: number
  actor: Actor
  text: string
  detail: string | null
  tone: Tone | null
  sim_time: number | null
}

const insert = db.prepare(
  `insert into run_events (run_id, scenario, created_at, actor, text, detail, tone, sim_time)
   values (?, ?, ?, ?, ?, ?, ?, ?)`
)

export function trace(
  runId: string,
  scenario: string,
  actor: Actor,
  text: string,
  { detail, tone, simTime }: { detail?: string; tone?: Tone; simTime?: number } = {}
) {
  insert.run(runId, scenario, Date.now(), actor, text, detail ?? null, tone ?? null, simTime ?? null)
}

export function linkCustomer(customerId: string, runId: string, scenario: string) {
  db.prepare('insert or replace into scenario_customers (customer_id, run_id, scenario) values (?, ?, ?)').run(
    customerId,
    runId,
    scenario
  )
}

export function scenarioOf(customerId: string) {
  return db.prepare('select run_id, scenario from scenario_customers where customer_id = ?').get(customerId) as
    | { run_id: string; scenario: string }
    | undefined
}

export function traceSince(runId: string, after: number) {
  return db
    .prepare(
      'select id, scenario, created_at, actor, text, detail, tone, sim_time from run_events where run_id = ? and id > ? order by id limit 1000'
    )
    .all(runId, after) as TraceRow[]
}
