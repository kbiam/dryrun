import path from 'node:path'

const nextConfig = {
  serverExternalPackages: ['better-sqlite3'],
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
}

export default nextConfig
