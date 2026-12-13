export function env(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing env ${name}`)
  return value
}

export const skipBilling = () => process.env.DEV_SKIP_BILLING === '1'
