import { spawn } from 'node:child_process'

const targets = {
  chaos: { key: 'TARGET_STRIPE_SECRET_KEY', path: '/api/chaos', secret: 'CHAOS_LISTEN_SECRET' },
  billing: { key: 'DRYRUN_STRIPE_SECRET_KEY', path: '/api/stripe-webhook', secret: 'DRYRUN_WEBHOOK_SECRET' },
}

const target = targets[process.argv[2]]
if (!target) {
  console.error('Usage: listen.mjs chaos|billing')
  process.exit(1)
}

console.log(`Put the whsec_… secret printed below into ${target.secret} in apps/dryrun/.env.local\n`)
spawn('stripe', ['listen', '--all-snapshot', '--api-key', process.env[target.key], '--forward-to', `localhost:3000${target.path}`], {
  stdio: 'inherit',
})
