import Link from 'next/link'

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="topbar">
        <nav className="nav">
          <Link href="/" className="logo">
            <span className="logo-mark" />
            DryRun
          </Link>
          <div className="links">
            <Link href="/#how">How it works</Link>
            <Link href="/#pricing">Pricing</Link>
            <Link href="/dashboard" className="nav-cta">Get started</Link>
          </div>
        </nav>
      </header>
      <main>{children}</main>
    </>
  )
}
