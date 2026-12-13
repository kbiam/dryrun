import type { Metadata } from 'next'
import Link from 'next/link'
import './globals.css'

export const metadata: Metadata = {
  title: 'DryRun',
  description: 'Crash tests for your Stripe billing',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="nav">
          <Link href="/" className="logo">DryRun</Link>
          <div className="links">
            <Link href="/dashboard">Dashboard</Link>
          </div>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
