'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { STATUS_LABEL, useAccount } from './account'

const NAV = [
  { href: '/dashboard', label: 'Overview', icon: '◧' },
  { href: '/dashboard/new', label: 'New test run', icon: '＋' },
  { href: '/dashboard/billing', label: 'Billing', icon: '$' },
]

export function Sidebar() {
  const pathname = usePathname()
  const { account } = useAccount(5000)
  const active = (href: string) =>
    href === '/dashboard' ? pathname === href || pathname.startsWith('/runs') : pathname.startsWith(href)

  return (
    <aside className="sidebar">
      <Link href="/" className="logo">
        <span className="logo-mark" />
        DryRun
      </Link>

      <div className="workspace">
        <span className="workspace-avatar">{(account?.email ?? 'W')[0].toUpperCase()}</span>
        <div>
          <b>{account?.email ?? 'Your workspace'}</b>
          {account && <span className={`pill ${account.status}`}>{STATUS_LABEL[account.status] ?? account.status}</span>}
        </div>
      </div>

      <nav className="side-nav">
        {NAV.map((item) => (
          <Link key={item.href} href={item.href} className={active(item.href) ? 'on' : ''}>
            <span className="side-icon">{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="side-foot">
        {account && (
          <a href={account.targetUrl} target="_blank" rel="noreferrer">
            Sample app: Acme ↗
          </a>
        )}
        <Link href="/">Back to website</Link>
      </div>
    </aside>
  )
}
