import { cookies } from 'next/headers'
import { db, type Account } from './db'
import { skipBilling } from './env'

export const ACCOUNT_COOKIE = 'dryrun_account'

export async function currentAccount() {
  const id = (await cookies()).get(ACCOUNT_COOKIE)?.value
  if (!id) return undefined
  return db.prepare('select * from accounts where id = ?').get(id) as Account | undefined
}

export function canRun(account: Account | undefined) {
  return skipBilling() || account?.status === 'active'
}
