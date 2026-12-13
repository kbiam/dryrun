import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

export type Account = {
  id: string
  email: string | null
  stripe_customer_id: string | null
  subscription_id: string | null
  status: 'pending' | 'active' | 'locked' | 'canceled'
  mrr_cents: number | null
  mrr_subscriptions: number | null
  mrr_measured_at: number | null
}

export type Run = {
  id: string
  account_id: string | null
  target_url: string
  spec: string
  status: 'pending' | 'running' | 'done' | 'failed'
  error: string | null
  created_at: number
}

export type Result = {
  id: number
  run_id: string
  scenario: string
  step: number
  check_name: string
  expected: string
  actual: string
  pass: number
  detail: string | null
}

const globalForDb = globalThis as unknown as { dryrunDb?: Database.Database }

function open() {
  const file = process.env.DRYRUN_DB ?? path.join(process.cwd(), 'dryrun.db')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.pragma('busy_timeout = 5000')
  db.exec(`
    create table if not exists accounts (
      id text primary key,
      email text,
      stripe_customer_id text,
      subscription_id text,
      status text not null default 'pending',
      created_at integer not null
    );
    create table if not exists runs (
      id text primary key,
      account_id text,
      target_url text not null,
      spec text not null,
      status text not null default 'pending',
      error text,
      created_at integer not null
    );
    create table if not exists results (
      id integer primary key autoincrement,
      run_id text not null,
      scenario text not null,
      step integer not null,
      check_name text not null,
      expected text not null,
      actual text not null,
      pass integer not null,
      detail text
    );
    create table if not exists chaos_rules (
      customer_id text primary key,
      mode text not null,
      target_url text not null
    );
    create table if not exists chaos_last_sub_event (
      customer_id text primary key,
      payload text not null
    );
    create table if not exists chaos_log (
      id integer primary key autoincrement,
      customer_id text not null,
      event_id text not null,
      type text not null,
      action text not null
    );
    create table if not exists processed_events (
      event_id text primary key
    );
    create table if not exists scenario_customers (
      customer_id text primary key,
      run_id text not null,
      scenario text not null
    );
    create table if not exists run_events (
      id integer primary key autoincrement,
      run_id text not null,
      scenario text not null,
      created_at integer not null,
      actor text not null,
      text text not null,
      detail text,
      tone text,
      sim_time integer
    );
    create index if not exists run_events_run on run_events (run_id, id);
  `)
  const columns = (db.prepare('pragma table_info(accounts)').all() as { name: string }[]).map((c) => c.name)
  for (const column of ['mrr_cents', 'mrr_subscriptions', 'mrr_measured_at']) {
    if (!columns.includes(column)) db.exec(`alter table accounts add column ${column} integer`)
  }
  return db
}

export const db = globalForDb.dryrunDb ?? open()
globalForDb.dryrunDb = db
