import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'

export type User = {
  customer_id: string
  status: string
  credits: number
  subscription_id: string | null
}

export type Mode = 'buggy' | 'fixed'

const globalForDb = globalThis as unknown as { acmeDb?: Database.Database }

function open() {
  const file = process.env.ACME_DB ?? path.join(process.cwd(), 'acme.db')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.exec(`
    create table if not exists users (
      customer_id text primary key,
      status text not null default 'unknown',
      credits integer not null default 0,
      subscription_id text
    );
    create table if not exists webhook_events (
      event_id text primary key
    );
    create table if not exists event_log (
      id integer primary key autoincrement,
      event_id text not null,
      type text not null,
      note text not null
    );
    create table if not exists settings (
      key text primary key,
      value text not null
    );
  `)
  return db
}

export const db = globalForDb.acmeDb ?? open()
globalForDb.acmeDb = db

export function getMode(): Mode {
  const row = db.prepare("select value from settings where key = 'mode'").get() as { value: Mode } | undefined
  return row?.value ?? 'buggy'
}

export function setMode(mode: Mode) {
  db.prepare("insert or replace into settings (key, value) values ('mode', ?)").run(mode)
}
