import { useState, useEffect } from 'react'
import { Link, Outlet, useNavigate, useLocation, useMatch } from 'react-router-dom'
import '@/styles/portal.css'
import { useAdminAuth } from '@/contexts/adminAuth'
import { ThemeToggle } from '@/components/ThemeToggle'
import { initials } from '../portal/portalUtils'
import { MaintenanceBanner } from '@/components/MaintenanceBanner'
import { BrandMark } from '@/components/BrandMark'

export interface AdminContext {
  uniqueId: string
}

function SessionDetailCrumbs() {
  const { state } = useLocation()
  const [listQuery] = useState<string>(() => state?.listQuery ?? '')

  return (
    <>
      <Link className="root" to={{ pathname: '/admin/sessions', search: listQuery }}>Sessions</Link>
      <span className="sep" aria-hidden="true">/</span>
      <span className="cur" aria-current="page">Detail</span>
    </>
  )
}

export function AdminPanel() {
  const { admin, logout, loading } = useAdminAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const sessionDetail = useMatch('/admin/sessions/:id')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)

  useEffect(() => {
    if (!loading && !admin) navigate('/admin/login', { replace: true })
  }, [loading, admin, navigate])

  useEffect(() => {
    if (!userMenuOpen) return
    const close = () => setUserMenuOpen(false)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [userMenuOpen])

  async function handleLogout() {
    await logout()
    navigate('/admin/login', { replace: true })
  }

  function goTo(path: string) {
    navigate(path)
    setDrawerOpen(false)
    window.scrollTo({ top: 0 })
  }

  if (loading) return (
    <div className="portal-root" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
      <p>Loading…</p>
    </div>
  )
  if (!admin) return null

  const path = location.pathname
  const crumb = path.includes('/maintenance') ? 'Maintenance mode'
    : path.includes('/settings') ? 'Settings'
    : path.includes('/resource-defaults') ? 'Defaults'
    : path.includes('/placement') ? 'Workload placement'
    : path.includes('/users') ? 'Users'
    : path.includes('/platform-stack') ? 'Platform stack'
    : path.includes('/pools') ? 'VTA pools'
    : path.includes('/load-testing') ? 'Load testing'
    : path.includes('/sessions') ? 'Sessions'
    : path.includes('/invitations') ? 'Invitations'
    : path.includes('/admins') ? 'Admins'
    : 'Dashboard'

  return (
    <div className="portal-root">
      <div className="p-app" data-drawer={drawerOpen ? 'open' : undefined}>
        {/* Sidebar */}
        <aside className="p-sidebar">
          <div className="sidebar-head">
            <a className="sidebar-brand" href="/admin">
              <BrandMark size={24} />
              <span>VTA Farm</span>
              <span className="admin-pill">Admin</span>
            </a>
          </div>

          <div className="sidebar-section">
            <div className="s-title">Control plane</div>
            {/* Dashboard is the index route, so match it exactly rather than by
                excluding every sibling — that list silently goes stale each time
                a page is added. */}
            <div
              className={`nav-item ${path.replace(/\/$/, '') === '/admin' ? 'active' : ''}`}
              onClick={() => goTo('/admin')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>
              Dashboard
            </div>
            <div
              className={`nav-item ${path.includes('/admins') ? 'active' : ''}`}
              onClick={() => goTo('/admin/admins')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
              Admins
            </div>
            <div
              className={`nav-item ${path.includes('/users') ? 'active' : ''}`}
              onClick={() => goTo('/admin/users')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              Users
            </div>
            <div
              className={`nav-item ${path.includes('/sessions') ? 'active' : ''}`}
              onClick={() => goTo('/admin/sessions')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01M6 18h.01"/></svg>
              Sessions
            </div>
            <div
              className={`nav-item ${path.includes('/resource-defaults') ? 'active' : ''}`}
              onClick={() => goTo('/admin/resource-defaults')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 1v4M15 1v4M9 19v4M15 19v4M1 9h4M1 15h4M19 9h4M19 15h4"/></svg>
              Defaults
            </div>
            <div
              className={`nav-item ${path.includes('/placement') ? 'active' : ''}`}
              onClick={() => goTo('/admin/placement')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><rect x="3" y="4" width="7" height="6" rx="1"/><rect x="14" y="4" width="7" height="6" rx="1"/><rect x="3" y="14" width="7" height="6" rx="1"/><path d="M14 17h7M18 14l3 3-3 3"/></svg>
              Placement
            </div>
            <div
              className={`nav-item ${path.includes('/pools') ? 'active' : ''}`}
              onClick={() => goTo('/admin/pools')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/></svg>
              VTA pools
            </div>
            <div
              className={`nav-item ${path.includes('/load-testing') ? 'active' : ''}`}
              onClick={() => goTo('/admin/load-testing')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M4 19V5M4 19h16"/><path d="m7 15 4-4 3 2 5-6"/><path d="M16 7h3v3"/></svg>
              Load testing
            </div>
            <div
              className={`nav-item ${path.includes('/platform-stack') ? 'active' : ''}`}
              onClick={() => goTo('/admin/platform-stack')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/></svg>
              Platform stack
            </div>
            <div
              className={`nav-item ${path.includes('/invitations') ? 'active' : ''}`}
              onClick={() => goTo('/admin/invitations')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              Invitations
            </div>
            <div
              className={`nav-item ${path.includes('/maintenance') ? 'active' : ''}`}
              onClick={() => goTo('/admin/maintenance')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M14.7 6.3a4 4 0 0 0-5-5L7 4l3 3 2.7-2.7a4 4 0 0 0 2 2Z"/><path d="m5 13-3.5 3.5a2.1 2.1 0 0 0 3 3L8 16"/><path d="m13 10 7.5 7.5a2.1 2.1 0 0 1-3 3L10 13"/></svg>
              Maintenance mode
            </div>
          </div>

          <div className="sidebar-foot">
            <div className="user-pop" data-open={userMenuOpen ? 'true' : 'false'}>
              <div className="user-menu" role="menu">
                <div className="menu-item" onClick={() => { setUserMenuOpen(false); goTo('/admin/settings') }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                  Settings
                </div>
                <div className="menu-sep" />
                <div className="menu-item destructive" onClick={() => { setUserMenuOpen(false); handleLogout() }}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
                  Sign out
                </div>
              </div>
              <div className="user-chip" onClick={e => { e.stopPropagation(); setUserMenuOpen(v => !v) }}>
                <span className="p-avatar" style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}>{initials(admin.unique_id)}</span>
                <div className="meta grow">
                  <div className="n" style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{admin.unique_id}</div>
                  <div className="e">Admin account</div>
                </div>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} style={{ width: 15, height: 15, color: 'var(--muted-foreground)' }}><path d="m18 15-6-6-6 6"/></svg>
              </div>
            </div>
          </div>
        </aside>

        <div className="drawer-scrim" onClick={() => setDrawerOpen(false)} />

        {/* Main */}
        <div className="p-main">
          <header className="p-topbar">
            <button className="btn btn-ghost btn-icon btn-sm menu-btn" onClick={() => setDrawerOpen(v => !v)} aria-label="Open menu">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M3 12h18M3 6h18M3 18h18"/></svg>
            </button>
            <nav className="crumb" aria-label="Breadcrumb" data-session-detail={sessionDetail ? true : undefined}>
              <button type="button" className="root" onClick={() => goTo('/admin')}>Admin</button>
              <span className="sep" aria-hidden="true">/</span>
              {sessionDetail
                ? <SessionDetailCrumbs key={sessionDetail.params.id} />
                : <span className="cur" aria-current="page">{crumb}</span>}
            </nav>
            <div className="spacer"/>
            <ThemeToggle />
          </header>

          <MaintenanceBanner admin />

          <Outlet context={{ uniqueId: admin.unique_id } satisfies AdminContext} />
        </div>
      </div>
    </div>
  )
}
