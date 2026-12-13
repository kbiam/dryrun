import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = { title: 'Acme admin' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="nav">
          <span className="logo">Acme</span>
          <span className="muted">Sample SaaS · $20/month</span>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  )
}
