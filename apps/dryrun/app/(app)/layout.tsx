import { Sidebar } from './sidebar'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <Sidebar />
      <div className="app-main">{children}</div>
    </div>
  )
}
