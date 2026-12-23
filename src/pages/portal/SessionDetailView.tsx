import { lazy, Suspense, useState, useEffect, useRef, type KeyboardEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link, useLocation, useParams, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { api, type SetupSession, type ApiError, type UpgradeComponent } from '@/lib/api'
import { statusBadge, fullStackPhases, phaseIndex, domainTypeBadge, vtaOnlyPhases, modeLabel } from './portalUtils'
import { PhaseStepper } from './PhaseStepper'
import { DidsEnrollAlert, DidsEnrollConfigRow, VtcInstallAlert, VtcInstallConfigRow, CollectedDidsCard, EndpointConfigRows, AdminKeysCard, ConfigLinkRow, ConnectedToCard, TrustRegistryStatusCard } from './FullStackOutputs'
import { useDidsEnroll, useVtcInstall } from './fullStackHooks'
import { PublicRESTCard } from './PublicRESTCard'
import { SessionServicesCard } from './SessionServicesCard'
import { SessionVersionsCard } from './SessionVersionsCard'
import { SessionLogConsole } from './SessionLogConsole'
import { SessionExportCard } from './SessionExportCard'
import { SessionPnmCard } from './SessionPnmCard'
import { VtaConnectionCard } from './VtaConnectionCard'
import { TrustRegistryCard } from '../TrustRegistryCard'
import { StackConfigEditor } from '../StackConfigEditor'
import { ExternalDIDPublicationCard } from './ExternalDIDPublicationCard'
import { SessionRecoveryModal } from '../SessionRecoveryModal'
import { recoveryComponentsForSession } from '../sessionRecovery'
import { useMaintenance } from '@/contexts/maintenance'
import { adminSessionActions } from './sessionActions'
import type { AdminContext } from '../admin/AdminPanel'
import type { PortalContext } from './Portal'
import { Badge } from '@/components/ui/badge'

type SessionTab = 'overview' | 'metrics' | 'incidents' | 'connections' | 'settings' | 'credentials'

const SESSION_TABS: Array<{ value: SessionTab; label: string }> = [
  { value: 'overview', label: 'Overview' },
  { value: 'connections', label: 'Connections' },
  { value: 'settings', label: 'Settings' },
]

const CREDENTIALS_TAB: { value: SessionTab; label: string } = {
  value: 'credentials',
  label: 'Credentials',
}

const METRICS_TAB: { value: SessionTab; label: string } = {
  value: 'metrics',
  label: 'Metrics',
}

const INCIDENTS_TAB: { value: SessionTab; label: string } = {
  value: 'incidents',
  label: 'Incidents',
}

const METRICS_QUERY_PARAMS = ['metrics_range'] as const
const INCIDENT_QUERY_PARAMS = ['range', 'status', 'page'] as const

function removeInactiveTabParams(params: URLSearchParams, tab: string | null) {
  if (tab !== 'metrics') {
    for (const key of METRICS_QUERY_PARAMS) params.delete(key)
  }
  if (tab !== 'incidents') {
    for (const key of INCIDENT_QUERY_PARAMS) params.delete(key)
  }
}

const SessionMetricsPanel = lazy(() => import('./SessionMetricsPanel').then(module => ({ default: module.SessionMetricsPanel })))
const SessionIncidentsPanel = lazy(() => import('./SessionIncidentsPanel').then(module => ({ default: module.SessionIncidentsPanel })))

export function SessionDetailView({ admin = false }: { admin?: boolean }) {
  const { id } = useParams<{ id: string }>()
  return <SessionDetailContent key={id} admin={admin} />
}

function SessionDetailContent({ admin }: { admin: boolean }) {
  const { state: maintenance } = useMaintenance()
  const maintenanceBlocked = !admin && maintenance?.enabled
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const context = useOutletContext<PortalContext | AdminContext>()
  const portal = 'loadSessions' in context ? context : undefined
  const location = useLocation()
  const [listQuery] = useState<string>(() => location.state?.listQuery ?? '')
  const listPath = admin ? '/admin/sessions' + (listQuery ? '?' + listQuery : '') : '/portal'
  const getSession = admin ? api.adminGetSession : api.getSession
  const [loadError, setLoadError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const sessionId = id!

  const [session, setSession] = useState<(SetupSession & { session_number?: number; owner?: string }) | null>(null)
  const [loading, setLoading] = useState(true)
  // A replacement pod can have the same service and session status as the old stream.
  const [logStream, setLogStream] = useState<{ source?: UpgradeComponent; generation: number }>({ generation: 0 })
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteInput, setDeleteInput] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [showRecovery, setShowRecovery] = useState(false)
  const [unreadIncidentCount, setUnreadIncidentCount] = useState(0)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const didsEnroll = useDidsEnroll(session, admin ? adminSessionActions : undefined)
  const vtcInstall = useVtcInstall(session?.mode === 'full_stack' ? session : null, admin ? adminSessionActions : undefined)

  useEffect(() => {
    let active = true
    getSession(sessionId).then(s => { if (active) setSession(s) }).catch((err: ApiError) => {
      if (active) setLoadError(err.status === 404 ? 'Session not found.' : err.message || 'Could not load session.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [getSession, sessionId, loadAttempt])

  const changingREST = session?.public_rest?.state === 'enabling' || session?.public_rest?.state === 'disabling'
  const refreshList = portal?.loadSessions
  const pollingSetup = !!session && !['running', 'complete', 'failed'].includes(session.status)
  useEffect(() => {
    if (!changingREST && !pollingSetup) return
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      try {
        const next = await getSession(sessionId)
        if (!active) return
        setSession(next)
        if (changingREST && next.public_rest?.state !== 'enabling' && next.public_rest?.state !== 'disabling') {
          refreshList?.()
          reconnectLogs('vta')
          return
        }
      } catch {
        // Keep polling through temporary connectivity failures.
      }
      if (active) timer = setTimeout(poll, 3000)
    }
    timer = setTimeout(poll, 3000)
    return () => { active = false; clearTimeout(timer) }
  }, [changingREST, pollingSetup, getSession, refreshList, sessionId])

  useEffect(() => {
    if (session?.status !== 'running') return
    let active = true
    const loadUnreadCount = () => {
      api.sessionIncidents(sessionId, {
        range: 'all',
        unread: true,
        page: 1,
        limit: 100,
      }, admin).then(result => {
        if (active) setUnreadIncidentCount(result.total ?? result.incidents.length)
      }).catch(() => {})
    }
    loadUnreadCount()
    const interval = setInterval(loadUnreadCount, 30_000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [admin, sessionId, session?.status])

  useEffect(() => {
    const next = new URLSearchParams(searchParams)
    removeInactiveTabParams(next, searchParams.get('tab'))
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  function reconnectLogs(source: UpgradeComponent) {
    setLogStream(previous => ({ source, generation: previous.generation + 1 }))
  }

  async function handleDelete() {
    if (deleteInput !== name) return
    setDeleteError('')
    setDeleting(true)
    try {
      await (admin ? api.adminDeleteSession(sessionId) : api.deleteSession(sessionId))
      portal?.loadSessions()
      navigate(listPath, { replace: true })
    } catch (err) {
      // Was silently swallowed: the spinner stopped, the agent was still there,
      // and nothing said why. On a confirmed destructive action that reads as
      // "it worked" until the list is refreshed.
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete the agent')
    }
    setDeleting(false)
  }

  // The route param is the agent's name — there is no opaque id any more — so
  // this stays right even before the session has loaded.
  const name = session?.vta_name ?? sessionId

  if (loading || (session && session.id !== sessionId)) return <section className="p-content"><p className="p-muted">Loading…</p></section>
  if (!session) return (
    <section className="p-content">
      <p role="alert">{loadError}</p>
      <button className="btn btn-outline btn-sm" onClick={() => { setLoading(true); setLoadAttempt(n => n + 1) }}>Retry</button>
    </section>
  )

  const isFullStack = session.mode !== 'vta_only'
  const vtaDid = isFullStack ? session.collected?.vta_did : session.vta_did
  const isAwaitingAdmin = isFullStack ? session.status === 'awaiting_admin_did' : session.status === 'vta_setup_complete'
  const setupPhases = isFullStack
    ? fullStackPhases(session.trust_registry?.enabled === true)
    : vtaOnlyPhases(session.connection_source === 'external')
  const setupFailed = session.status === 'failed'
  const canRecover = recoveryComponentsForSession(
    session.mode,
    session.failed_stage,
    session.trust_registry?.enabled,
  ).length > 0
  const setupProgressStatus = setupFailed ? session.failed_stage ?? 'running' : session.status
  const setupPhaseIndex = Math.max(0, phaseIndex(setupPhases, setupProgressStatus))
  const isFullStackCompleted = isFullStack && session.status === 'running'
  const tabsWithMetrics = session.status === 'running'
    ? [SESSION_TABS[0], METRICS_TAB, INCIDENTS_TAB, ...SESSION_TABS.slice(1)]
    : SESSION_TABS
  const availableTabs = isFullStackCompleted
    ? [...tabsWithMetrics.slice(0, -1), CREDENTIALS_TAB, tabsWithMetrics.at(-1)!]
    : tabsWithMetrics
  const sessionTabs = admin ? availableTabs.filter(tab => tab.value !== 'connections') : availableTabs
  const requestedTab = searchParams.get('tab')
  const defaultTab: SessionTab = !admin && (isAwaitingAdmin || session.status === 'awaiting_did_publication')
    ? 'connections'
    : 'overview'
  const activeTab = sessionTabs.some(tab => tab.value === requestedTab)
    ? requestedTab as SessionTab
    : defaultTab

  function selectTab(tab: SessionTab) {
    const next = new URLSearchParams(searchParams)
    if (tab === defaultTab) next.delete('tab')
    else next.set('tab', tab)
    removeInactiveTabParams(next, tab)
    setSearchParams(next, { replace: true })
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % sessionTabs.length
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + sessionTabs.length) % sessionTabs.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = sessionTabs.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    selectTab(sessionTabs[nextIndex].value)
    tabRefs.current[nextIndex]?.focus()
  }

  const configurationCard = (
    <div className="p-card">
      <div className="card-header"><h3 className="card-title">Configuration</h3></div>
      <div className="card-content p-col gap-12" style={{ paddingTop: 14 }}>
        <div className="p-row between"><span className="p-muted text-sm">Mode</span><span className="p-badge badge-secondary">{modeLabel(session.mode)}</span></div>
        {session.domain && (
          <>
            <hr className="p-sep"/>
            <div className="p-row between center">
              <span className="p-muted text-sm">Domain</span>
              <div className="p-row gap-8 center">
                <span className="p-mono text-xs">{session.domain}</span>
                {domainTypeBadge(session.domain_type)}
              </div>
            </div>
          </>
        )}
        {!admin && session.domain_type === 'custom' && (
          <div className="field-hint" style={{ marginTop: -4 }}>
            Your own domain —{' '}
            <button type="button" className="btn btn-ghost btn-sm" style={{ padding: 0, height: 'auto' }}
              onClick={() => navigate('/portal/domains')}>
              manage it under Domains
            </button>
            . Its hostnames can't be changed: this agent's DIDs embed them permanently.
          </div>
        )}
        <hr className="p-sep"/>
        <div className="p-row between"><span className="p-muted text-sm">Created</span><span className="text-sm">{new Date(session.created_at).toLocaleString()}</span></div>
        {!isFullStack && session.url && (
          <><hr className="p-sep"/><ConfigLinkRow label="VTA" href={`${session.url}/health`} value={`${session.url}/health`} /></>
        )}
        {isFullStackCompleted && <EndpointConfigRows urls={session.urls} />}
        {isFullStackCompleted && <DidsEnrollConfigRow {...didsEnroll} />}
        {isFullStackCompleted && <VtcInstallConfigRow {...vtcInstall} />}
      </div>
    </div>
  )

  const hasManagedDNS = session.domain_type !== 'custom' && (isFullStack || !!session.url)
  const dangerZone = (
    <div className="p-card" style={{ borderColor: 'color-mix(in srgb, var(--destructive) 30%, transparent)' }}>
      <div className="card-header">
        <h3 className="card-title" style={{ color: 'var(--destructive)' }}>Danger Zone</h3>
      </div>
      <div className="card-content">
        <hr className="p-sep" style={{ marginBottom: 14 }} />
        <div className="p-col" style={{ gap: 0 }}>
          <span className="text-sm fw-600">Delete Agent</span>
          <span className="p-muted text-xs" style={{ margin: '4px 0 14px' }}>
            <strong>Permanently</strong>
            {' '}removes the agent and all session data.
            {hasManagedDNS && ' Its DNS records will also be deleted.'}
            {session.domain_type === 'custom' && ' Your own DNS records are left untouched.'}
          </span>
          <div>
            <button className="btn btn-destructive btn-sm" onClick={() => setShowDeleteConfirm(true)} disabled={maintenanceBlocked || changingREST} title={maintenanceBlocked ? 'Maintenance mode is active' : undefined}>
              Delete Agent
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <section className="p-content">
      {admin && <Link className="btn btn-outline btn-sm mb-[16px]" to={listPath}>
        <ArrowLeft aria-hidden="true" /> Back to sessions
      </Link>}
      <div className="page-head">
        <div>
          {!admin && <div className="p-row gap-12" style={{ marginBottom: 6 }}>
            <button className="btn btn-ghost btn-sm session-back-button" onClick={() => { portal?.loadSessions(); navigate(listPath) }} style={{ padding: '0 8px 0 6px' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="m15 18-6-6 6-6"/></svg>
              Agents
            </button>
          </div>}
          <div className="p-row gap-12 center wrap-flex">
            <h1 className="p-mono" style={{ fontFamily: 'var(--font-mono)', fontSize: 22, whiteSpace: 'nowrap', marginBottom: 0 }}>{name}</h1>
            {statusBadge(session.status)}
          </div>
          {admin && session.owner && <p className="sub">#{session.session_number} · {session.owner}</p>}
        </div>
      </div>

      {/* Failure banner */}
      {session.status === 'failed' && (
        <div className="p-alert alert-destructive" style={{ marginBottom: 20 }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M18 6 6 18M6 6l12 12"/></svg>
          <div className="grow">
            <p className="alert-title">Setup failed</p>
            <p className="alert-desc">
              {session.error_msg ?? 'An error occurred during setup.'}{' '}
              {canRecover ? 'Choose an image and retry this deployment, or delete the agent.' : 'Delete this agent and create a new one to try again.'}
            </p>
          </div>
          <div className="p-row gap-8" style={{ flexShrink: 0 }}>
            {canRecover && <button className="btn btn-default btn-sm" onClick={() => setShowRecovery(true)}>Recover</button>}
            <button className="btn btn-destructive btn-sm" onClick={() => setShowDeleteConfirm(true)} disabled={maintenanceBlocked}>Delete agent</button>
          </div>
        </div>
      )}

      {session.status !== 'running' && (
        <PhaseStepper phases={setupPhases} currentIndex={setupPhaseIndex} failed={setupFailed} />
      )}

      <div className="session-tabs" role="tablist" aria-label="Agent details">
        {sessionTabs.map((tab, index) => (
          <button
            key={tab.value}
            ref={element => { tabRefs.current[index] = element }}
            id={`session-tab-${tab.value}`}
            className="session-tab"
            type="button"
            role="tab"
            aria-controls={`session-panel-${tab.value}`}
            aria-selected={activeTab === tab.value}
            tabIndex={activeTab === tab.value ? 0 : -1}
            onClick={() => selectTab(tab.value)}
            onKeyDown={event => handleTabKey(event, index)}
          >
            {tab.label}
            {tab.value === 'incidents' && unreadIncidentCount > 0 && (
              <Badge variant="destructive" className="ml-1.5 min-w-5 px-1.5 tabular-nums" aria-label={`${unreadIncidentCount} unread incidents`}>
                {unreadIncidentCount > 99 ? '99+' : unreadIncidentCount}
              </Badge>
            )}
          </button>
        ))}
      </div>

      <section
        id="session-panel-overview"
        role="tabpanel"
        aria-labelledby="session-tab-overview"
        hidden={activeTab !== 'overview'}
      >
        {isFullStackCompleted && (
          <>
            <TrustRegistryStatusCard registry={session.trust_registry} onOpenSettings={() => selectTab('settings')} />
            <DidsEnrollAlert {...didsEnroll} />
            <VtcInstallAlert {...vtcInstall} />
          </>
        )}
        <div className="p-grid-2 session-overview-grid" style={{ alignItems: 'start' }}>
          <SessionLogConsole admin={admin} key={logStream.generation} sessionId={sessionId} status={session.status}
            registryPhase={session.trust_registry?.phase} registryDid={session.trust_registry?.did}
            source={logStream.source} />
          <div>
            {isFullStackCompleted && (
              <CollectedDidsCard
                collected={session.collected}
                registryDid={session.trust_registry?.did || undefined}
              />
            )}
            {!isFullStack && session.vta_did && <CollectedDidsCard collected={{ vta_did: session.vta_did }} />}
            {!isFullStack && <ConnectedToCard session={session} admin={admin} />}
            {configurationCard}
          </div>
        </div>
      </section>

      {!admin && <section
        id="session-panel-connections"
        role="tabpanel"
        aria-labelledby="session-tab-connections"
        hidden={activeTab !== 'connections'}
      >
        {!isFullStack && <ExternalDIDPublicationCard session={session} onValidated={() => {
          getSession(sessionId).then(setSession).catch(() => {})
        }} />}
        {vtaDid && !['provisioning', 'running', 'complete', 'failed'].includes(session.status) && (
          <VtaConnectionCard key={sessionId} session={session} sessionId={sessionId} vtaDid={vtaDid} ready={isAwaitingAdmin} onSessionChange={setSession} />
        )}
        {session.status === 'running' && (vtaDid ? (
          <SessionPnmCard sessionId={sessionId} vtaDid={vtaDid} onVtaRestarted={() => reconnectLogs('vta')} />
        ) : (
          <div className="p-alert alert-warning" role="alert">
            <div className="grow">
              <p className="alert-title">Connection controls unavailable</p>
              <p className="alert-desc">This agent does not have a VTA DID yet.</p>
            </div>
          </div>
        ))}
        {isFullStack && session.status !== 'running' && !isAwaitingAdmin && (
          <div className="p-card">
            <div className="card-content session-acl-empty">
              <p className="p-muted text-sm">Administrator connection controls will appear here when setup reaches the Admin DID step.</p>
            </div>
          </div>
        )}
      </section>}

      {session.status === 'running' && (
        <section
          id="session-panel-metrics"
          role="tabpanel"
          aria-labelledby="session-tab-metrics"
          hidden={activeTab !== 'metrics'}
        >
          {activeTab === 'metrics' && (
            <Suspense fallback={<p className="p-muted">Loading metrics…</p>}>
              <SessionMetricsPanel sessionId={sessionId} admin={admin} />
            </Suspense>
          )}
        </section>
      )}

      {session.status === 'running' && (
        <section
          id="session-panel-incidents"
          role="tabpanel"
          aria-labelledby="session-tab-incidents"
          hidden={activeTab !== 'incidents'}
        >
          {activeTab === 'incidents' && (
            <Suspense fallback={<p className="p-muted">Loading incidents…</p>}>
              <SessionIncidentsPanel
                sessionId={sessionId}
                {...(admin ? { admin: true } : {
                  unreadCount: unreadIncidentCount,
                  onIncidentsRead: (count: number) => setUnreadIncidentCount(current => Math.max(0, current - count)),
                })}
              />
            </Suspense>
          )}
        </section>
      )}

      <section
        id="session-panel-settings"
        role="tabpanel"
        aria-labelledby="session-tab-settings"
        hidden={activeTab !== 'settings'}
      >
        <div className="session-settings-column">
          {session.status === 'running' && (
            <>
              {!admin && portal && !isFullStack && session.public_rest && (
                <PublicRESTCard sessionId={sessionId} access={session.public_rest} url={session.url} canEnable={portal.fullstackAccess}
                  onUpdate={access => {
                    setSession(current => current && { ...current, public_rest: access, url: undefined })
                    if (access.state === 'enabled' || access.state === 'disabled') setLoadAttempt(n => n + 1)
                  }}
                  onRefresh={() => { setLoadAttempt(n => n + 1); refreshList?.() }}
                />
              )}
              <SessionServicesCard admin={admin} session={session} onRestarted={reconnectLogs} />
              <SessionVersionsCard admin={admin}
                session={session}
                onUpgraded={() => getSession(sessionId).then(setSession).catch(() => {})}
              />
              {isFullStack && session.trust_registry?.state !== 'active' && (
                <TrustRegistryCard admin={admin} readOnly={admin}
                  sessionId={sessionId}
                  onEnabled={registry => setSession(current => current ? { ...current, trust_registry: registry } : current)}
                />
              )}
              <StackConfigEditor readOnly={admin} sessionId={sessionId} vtaOnly={!isFullStack} />
            </>
          )}
          <SessionExportCard
            session={session}
            sessionId={sessionId}
            admin={admin}
            retentionDays={admin || portal?.fullstackAccess ? 30 : 7}
          />
        </div>
        <div className="session-danger-zone">
          <hr className="p-sep" />
          {dangerZone}
        </div>
      </section>

      {isFullStackCompleted && (
        <section
          id="session-panel-credentials"
          role="tabpanel"
          aria-labelledby="session-tab-credentials"
          hidden={activeTab !== 'credentials'}
        >
          <AdminKeysCard session={session} />
        </section>
      )}

      {/* Delete confirm overlay */}
      {showDeleteConfirm && (
        <div className="p-overlay">
          <div className="p-dialog">
            <div className="dialog-header">
              <h3 className="dialog-title">Delete this agent?</h3>
              <p className="dialog-desc">
                This permanently destroys <span className="p-mono">{name}</span> and its session data.
                {hasManagedDNS && ' Its DNS records will also be deleted.'} This cannot be undone.
                {isFullStack && <> Agents using this stack's mediator or DID hosting will stop working.</>}
                {session.connection_source === 'external' && <> Remove its DID log and any ACL entry from your external hosting service yourself.</>}
              </p>
            </div>
            <div className="dialog-body">
              {session.domain_type === 'custom' && (
                <div className="p-alert alert-warning">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/></svg>
                  <div className="grow">
                    <p className="alert-title">Your DNS records stay as they are</p>
                    <p className="alert-desc">
                      Delete the four CNAMEs at your provider afterwards — a record left
                      pointing at a service you no longer run is a security risk. Your domain
                      stays attached and can back a new agent.
                    </p>
                  </div>
                </div>
              )}
              <div>
                <label className="p-label">Type the agent's name <span className="p-mono">{name}</span> to confirm</label>
                <input className="p-input p-mono" placeholder={name} value={deleteInput} onChange={e => setDeleteInput(e.target.value)} />
              </div>
              {deleteError && (
                <p style={{ margin: '12px 0 0', fontSize: 13, color: 'var(--destructive)' }}>{deleteError}</p>
              )}
            </div>
            <div className="dialog-footer">
              <button className="btn btn-ghost" onClick={() => setShowDeleteConfirm(false)}>Cancel</button>
              <button className="btn btn-destructive" onClick={handleDelete} disabled={maintenanceBlocked || changingREST || deleting || deleteInput !== name}>
                {deleting ? 'Deleting…' : 'Delete Agent'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showRecovery && (
        <SessionRecoveryModal admin={admin}
          session={session}
          onClose={started => {
            setShowRecovery(false)
            if (started) getSession(sessionId).then(setSession).catch(() => {})
          }}
        />
      )}
    </section>
  )
}
