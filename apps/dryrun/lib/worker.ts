import { db } from './db'
import { executeRun } from './runner'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const globalForWorker = globalThis as unknown as { dryrunWorker?: boolean }

async function loop() {
  while (true) {
    const run = db.prepare("select id from runs where status = 'pending' order by created_at limit 1").get() as
      | { id: string }
      | undefined

    if (!run) {
      await sleep(1000)
      continue
    }

    db.prepare("update runs set status = 'running' where id = ?").run(run.id)
    try {
      await executeRun(run.id)
      db.prepare("update runs set status = 'done' where id = ?").run(run.id)
    } catch (error) {
      console.error(`run ${run.id} failed`, error)
      db.prepare("update runs set status = 'failed', error = ? where id = ?").run(String(error), run.id)
    }
  }
}

export function startWorker() {
  if (globalForWorker.dryrunWorker) return
  globalForWorker.dryrunWorker = true
  db.prepare("update runs set status = 'failed', error = 'Server restarted during the run' where status = 'running'").run()
  loop()
}
