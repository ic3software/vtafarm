import { useState, useEffect, useCallback, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, ALL_COMPONENTS, type AdminSessionResourceSummary, type AdminSetupSession, type SetupMode, type SetupStatus, type UpgradeBatchSummary, type UpgradeComponent } from '@/lib/api'
import { UpgradeModal } from './UpgradeModal'
import { ResourceModal } from './ResourceModal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { pageNumbers } from '@/lib/utils'

const createdAtFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' })

function ResourceLine({ resource }: { resource: AdminSessionResourceSummary }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <span>
        <span className="p-muted">{resource.component} </span>
        CPU {resource.cpu_request || '—'} / {resource.cpu_limit || 'Unlimited'} · Memory {resource.memory_request || '—'} / {resource.memory_limit || 'Unlimited'}
      </span>
      <Badge variant="outline" className={`p-badge ${resource.customized ? 'badge-warning' : 'badge-success'}`}>
        {resource.customized ? 'Customized' : 'Default'}
      </Badge>
    </span>
  )
}

function ResourceSettings({ resources }: { resources: AdminSessionResourceSummary[] }) {
  if (!resources?.length) return <span className="p-muted">Unavailable</span>
  const [first, ...rest] = resources
  if (!rest.length) return <ResourceLine resource={first} />
  return (
    <details className="group">
      <summary className="flex w-fit cursor-pointer items-center gap-2">
        <ResourceLine resource={first} />
        <span className="p-muted group-open:hidden">+{rest.length}</span>
        <span className="p-muted hidden group-open:inline">−</span>
      </summary>
      {rest.map(resource => (
        <div key={resource.component} className="mt-1"><ResourceLine resource={resource} /></div>
      ))}
    </details>
  )
}

function statusBadge(status: string) {
  if (status === 'running') return 'badge-success'
  if (status === 'failed') return 'badge-destructive'
  if (status === 'awaiting_admin_did') return 'badge-warning'
  return 'badge-secondary'
}

const modeLabels: Record<SetupMode, string> = {
  vta_only: 'VTA only',
  full_stack: 'Full stack',
}

function modeFromQuery(value: string | null): SetupMode | null {
  return value === 'vta_only' || value === 'full_stack' ? value : null
}

function pageFromQuery(value: string | null) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

const PAGE_SIZES = [20, 50, 100, 500] as const

function pageSizeFromQuery(value: string | null) {
  const parsed = Number(value)
  return PAGE_SIZES.find(size => size === parsed) ?? PAGE_SIZES[0]
}

function statusLabel(status: string) {
  const label = status.replaceAll('_', ' ')
    .replace(/\bdid\b/gi, 'DID')
    .replace(/\bvta\b/gi, 'VTA')
    .replace(/\bvtc\b/gi, 'VTC')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

function SessionSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [input, setInput] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = input.trim()
      if (next !== value) onChange(next)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [input, onChange, value])

  return (
    <div className="input-group" style={{ flex: '0 1 320px', maxWidth: '100%', marginRight: 4 }}>
      <input
        className="p-input"
        type="search"
        value={input}
        onChange={event => setInput(event.target.value)}
        placeholder="Search session, ID, email, or user"
        aria-label="Search sessions"
      />
      {input && (
        <button className="ig-suffix" type="button" onClick={() => setInput('')}>
          Clear
        </button>
      )}
    </div>
  )
}

const modeComponents: Record<string, UpgradeComponent[]> = {
  vta_only: ['vta'],
  full_stack: ['vta', 'mediator', 'dids', 'vtc'],
}

type ModalState =
  | { kind: 'create'; selection: string[]; defaultComponents: UpgradeComponent[]; availableComponents: UpgradeComponent[] }
  | { kind: 'progress'; batchId: number }
  | { kind: 'resources'; sessions: Array<{ id: string; mode: string }> }
  | null

export function SessionsView() {
  const [searchParams, setSearchParams] = useSearchParams()
  const searchParamsString = searchParams.toString()
  const modeFilter = modeFromQuery(searchParams.get('mode'))
  const statusFilter = (searchParams.get('status') ?? '') as SetupStatus | ''
  const searchQuery = (searchParams.get('q') ?? '').trim()
  const page = pageFromQuery(searchParams.get('page'))
  const pageSize = pageSizeFromQuery(searchParams.get('page_size'))
  const [sessions, setSessions] = useState<AdminSetupSession[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  // vta_name → mode, so the upgrade modal can pre-check the right components
  const [selected, setSelected] = useState<Map<string, string>>(new Map())
  const [modal, setModal] = useState<ModalState>(null)
  const [activeBatch, setActiveBatch] = useState<UpgradeBatchSummary | null>(null)
  const [availableStatuses, setAvailableStatuses] = useState<SetupStatus[]>([])
  const requestSequence = useRef(0)
  const fetchPage = useCallback((p: number) => {
    const sequence = ++requestSequence.current
    return api.adminListSessions(p, {
      mode: modeFilter ?? undefined,
      query: searchQuery || undefined,
      status: statusFilter || undefined,
      pageSize,
    })
      .then(res => {
        if (sequence !== requestSequence.current) return
        const lastPage = Math.max(1, Math.ceil(res.total / pageSize))
        if (p > lastPage) {
          const params = new URLSearchParams(searchParamsString)
          if (lastPage === 1) params.delete('page')
          else params.set('page', String(lastPage))
          setSearchParams(params, { replace: true })
          return
        }
        setSessions(res.items)
        setTotal(res.total)
        setAvailableStatuses(res.statuses)
        setLoadError('')
      })
      .catch(err => {
        if (sequence !== requestSequence.current) return
        setLoadError(err instanceof Error ? err.message : 'Failed to load sessions')
      })
      .finally(() => {
        if (sequence === requestSequence.current) setLoading(false)
      })
  }, [modeFilter, pageSize, searchParamsString, searchQuery, setSearchParams, statusFilter])

  // Surface a batch that is still running/paused (e.g. started in a previous
  // visit) so the admin can get back to its progress view.
  const refreshActiveBatch = useCallback(() => (
    api.listUpgrades(true)
      .then(async batches => {
        const active = batches.find(b => b.status === 'running' || b.status === 'paused')
        if (!active) {
          setActiveBatch(null)
          return
        }
        try {
          const [stack, detail] = await Promise.all([
            api.getPlatformStack(),
            api.getUpgrade(active.id),
          ])
          // Platform-only batches are managed beside that stack. Surfacing one
          // here would put Resume/Cancel back on a page that no longer lists it.
          const platformOnly = stack.exists && !!stack.id && detail.tasks.length > 0
            && detail.tasks.every(task => task.session_id === stack.id)
          setActiveBatch(platformOnly ? null : active)
        } catch {
          setActiveBatch(active)
        }
      })
      .catch(() => {})
  ), [])

  // Session results and the upgrade banner have independent lifecycles. Search
  // and mode changes must not refetch upgrade history.
  useEffect(() => { void fetchPage(page) }, [fetchPage, page])
  useEffect(() => { void refreshActiveBatch() }, [refreshActiveBatch])

  const updateSearch = useCallback((next: string) => {
    setLoading(true)
    const params = new URLSearchParams(searchParamsString)
    if (next) params.set('q', next)
    else params.delete('q')
    params.delete('page')
    setSearchParams(params, { replace: true })
  }, [searchParamsString, setSearchParams])

  const hasActiveSetup = sessions.some(session => ![
    'running', 'failed', 'awaiting_admin_did', 'awaiting_did_publication',
    'vta_setup_complete', 'pool_prepared', 'pool_waiting',
  ].includes(session.status))
  useEffect(() => {
    if (!hasActiveSetup) return
    const timer = setInterval(() => { void fetchPage(page) }, 3000)
    return () => clearInterval(timer)
  }, [fetchPage, hasActiveSetup, page])

  function loadPage(p: number) {
    setLoading(true)
    if (p === page) {
      void fetchPage(p)
      return
    }
    const params = new URLSearchParams(searchParamsString)
    if (p > 1) params.set('page', String(p))
    else params.delete('page')
    setSearchParams(params)
  }

  function setFilter(mode: SetupMode | null) {
    if (mode === modeFilter) return
    setLoading(true)
    const params = new URLSearchParams(searchParamsString)
    if (mode) params.set('mode', mode)
    else params.delete('mode')
    params.delete('page')
    setSearchParams(params)
  }

  function setStatus(status: SetupStatus | '') {
    if (status === statusFilter) return
    setLoading(true)
    const params = new URLSearchParams(searchParamsString)
    if (status) params.set('status', status)
    else params.delete('status')
    params.delete('page')
    setSearchParams(params)
  }

  function setPageSize(size: number) {
    if (size === pageSize) return
    setLoading(true)
    const params = new URLSearchParams(searchParamsString)
    if (size === PAGE_SIZES[0]) params.delete('page_size')
    else params.set('page_size', String(size))
    params.delete('page')
    setSearchParams(params)
  }

  function closeModal(didUpgrade: boolean) {
    setModal(null)
    void refreshActiveBatch()
    if (didUpgrade) {
      setSelected(new Map())
      setLoading(true)
      void fetchPage(page)
    }
  }

  function toggleSelected(s: AdminSetupSession) {
    setSelected(prev => {
      const next = new Map(prev)
      if (next.has(s.vta_name)) next.delete(s.vta_name)
      else next.set(s.vta_name, s.mode)
      return next
    })
  }

  const eligibleOnPage = sessions.filter(s => s.status === 'running')
  const allPageSelected = eligibleOnPage.length > 0 && eligibleOnPage.every(s => selected.has(s.vta_name))

  function togglePageSelection() {
    setSelected(prev => {
      const next = new Map(prev)
      if (allPageSelected) eligibleOnPage.forEach(s => next.delete(s.vta_name))
      else eligibleOnPage.forEach(s => next.set(s.vta_name, s.mode))
      return next
    })
  }

  // Union of the selected sessions' components — pre-checked in the modal.
  function selectedComponents(): UpgradeComponent[] {
    const set = new Set<UpgradeComponent>()
    for (const mode of selected.values()) {
      for (const c of modeComponents[mode] ?? ['vta']) set.add(c)
    }
    return set.size > 0 ? [...set] : ['vta']
  }

  function availableComponents(): UpgradeComponent[] {
    return [...selected.values()].some(mode => mode === 'full_stack') ? ALL_COMPONENTS : ['vta']
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const statusOptions = statusFilter && !availableStatuses.includes(statusFilter)
    ? [statusFilter, ...availableStatuses]
    : availableStatuses
  return (
    <section className="p-content">
      <div className="page-head">
        <div>
          <h1 className="sr-only">Sessions</h1>
          <p className="sub">Open a session to view its monitoring and logs. Select running sessions for bulk changes.</p>
        </div>
      </div>

      <div className="p-row" style={{ gap: 8, marginBottom: 14, flexWrap: 'wrap', paddingBottom: 3 }}>
        <SessionSearch key={searchQuery} value={searchQuery} onChange={updateSearch} />
        <div style={{ flex: '0 0 190px', width: 190 }}>
          <Select
            value={statusFilter || 'all'}
            onValueChange={value => setStatus(value === 'all' ? '' : value as SetupStatus)}
          >
            <SelectTrigger aria-label="Filter sessions by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start" className="w-(--radix-select-trigger-width)">
              <SelectItem value="all">All statuses</SelectItem>
              {statusOptions.map(status => (
                <SelectItem key={status} value={status}>{statusLabel(status)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div style={{ flex: '0 0 160px', width: 160 }}>
          <Select
            value={modeFilter ?? 'all'}
            onValueChange={value => setFilter(value === 'all' ? null : value as SetupMode)}
          >
            <SelectTrigger aria-label="Filter sessions by mode">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start" className="w-(--radix-select-trigger-width)">
              <SelectItem value="all">All modes</SelectItem>
              {Object.entries(modeLabels).map(([mode, label]) => (
                <SelectItem key={mode} value={mode}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div style={{ flex: '0 0 160px', width: 160 }}>
          <Select
            value={String(pageSize)}
            onValueChange={value => setPageSize(Number(value))}
          >
            <SelectTrigger className="w-full" aria-label="Rows per page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="start" className="w-(--radix-select-trigger-width)">
              {PAGE_SIZES.map(size => (
                <SelectItem key={size} value={String(size)}>{size} per page</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {loadError && (
        <div className="p-row" role="alert" style={{ alignItems: 'center', gap: 10, marginBottom: 14, color: 'var(--destructive)' }}>
          <span>{loadError}</span>
          <button className="btn btn-outline btn-sm" onClick={() => loadPage(page)}>Retry</button>
        </div>
      )}

      {activeBatch && (
        <div className="p-row" style={{
          alignItems: 'center', gap: 10, padding: '10px 14px', marginBottom: 14, fontSize: 13,
          border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'color-mix(in srgb, var(--muted) 40%, transparent)',
        }}>
          <span className={`p-badge ${activeBatch.status === 'paused' ? 'badge-warning' : 'badge-default'}`}>
            {activeBatch.status}
          </span>
          <span style={{ flex: 1 }}>
            Upgrade batch #{activeBatch.id} — {activeBatch.components.join(', ')}
            {activeBatch.initiator === 'user' && ' (user-initiated)'}
          </span>
          <button className="btn btn-outline btn-sm" onClick={() => setModal({ kind: 'progress', batchId: activeBatch.id })}>
            View progress
          </button>
        </div>
      )}

      {selected.size > 0 && (
        <div className="p-row wrap-flex" style={{ alignItems: 'center', gap: 10, marginBottom: 14, fontSize: 13 }}>
          <span>{selected.size} selected</span>
          <button className="btn btn-default btn-sm"
            onClick={() => setModal({
              kind: 'create',
              selection: [...selected.keys()],
              defaultComponents: selectedComponents(),
              availableComponents: availableComponents(),
            })}>
            Upgrade selected
          </button>
          <button className="btn btn-outline btn-sm"
            onClick={() => setModal({
              kind: 'resources',
              sessions: [...selected].map(([id, mode]) => ({ id, mode })),
            })}>
            Edit resources
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => setSelected(new Map())}>
            Clear
          </button>
        </div>
      )}

      <div className="table-wrap" aria-busy={loading}>
        <table className="p-table admin-session-list" style={{ opacity: loading && sessions.length > 0 ? 0.65 : 1 }}>
          <thead>
            <tr>
              <th style={{ width: 44 }}>
                <input type="checkbox" checked={allPageSelected} disabled={eligibleOnPage.length === 0}
                  onChange={togglePageSelection} aria-label="Select all running sessions on this page" />
              </th>
              <th>Session</th>
              <th>User</th>
              <th>Mode</th>
              <th>Status</th>
              <th title="CPU and memory values show request / limit">Current resource settings</th>
              <th>Edit Resources</th>
              <th>Created at</th>
            </tr>
          </thead>
          <tbody>
            {loading && sessions.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '20px 0', color: 'var(--muted-foreground)', fontSize: 13 }}>
                  Loading…
                </td>
              </tr>
            ) : sessions.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '20px 0', color: 'var(--muted-foreground)', fontSize: 13 }}>
                  {searchQuery || modeFilter || statusFilter ? 'No sessions match these filters.' : 'No sessions yet.'}
                </td>
              </tr>
            ) : sessions.map(s => (
              <tr key={s.id} className="session-row">
                <td>
                  <input type="checkbox" checked={selected.has(s.vta_name)} disabled={s.status !== 'running'}
                    onChange={() => toggleSelected(s)} aria-label={`Select session ${s.vta_name}`} />
                </td>
                <td>
                  <Link className="session-row-link p-mono" to={encodeURIComponent(s.vta_name)} state={{ listQuery: searchParamsString }}>
                    {s.vta_name}
                  </Link>
                  <div className="p-muted text-xs">#{s.id}</div>
                </td>
                <td>
                  <div style={{ fontSize: 12 }}>{s.user_email ?? s.user_unique_id}</div>
                  <div className="p-mono" style={{ fontSize: 11.5, color: 'var(--muted-foreground)' }}>
                    #{s.user_id} · {s.user_unique_id}
                  </div>
                </td>
                <td><span className="p-badge badge-default">{modeLabels[s.mode] ?? s.mode}</span></td>
                <td title={s.error_msg || undefined}>
                  <span className={`p-badge ${statusBadge(s.status)}`}>{statusLabel(s.status)}</span>
                </td>
                <td><ResourceSettings resources={s.resources} /></td>
                <td>
                  <Button type="button" size="sm" variant="outline"
                    disabled={s.status !== 'running'}
                    aria-label={`Edit resources for ${s.vta_name}`}
                    onClick={() => setModal({ kind: 'resources', sessions: [{ id: s.vta_name, mode: s.mode }] })}
                  >
                    Edit
                  </Button>
                </td>
                <td style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                  <time dateTime={s.created_at}>{createdAtFormat.format(new Date(s.created_at))}</time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="p-row wrap-flex" style={{ alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
        <span style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
          Total {total} session{total === 1 ? '' : 's'}
        </span>
        <div className="p-row gap-8 wrap-flex" style={{ alignItems: 'center' }}>
          <button
            className="btn btn-outline btn-sm"
            disabled={loading || page <= 1}
            onClick={() => loadPage(page - 1)}
          >
            Previous
          </button>
          {pageNumbers(page, totalPages).map((p, i) => p === '…' ? (
            <span key={`gap-${i}`} style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>…</span>
          ) : (
            <button
              key={p}
              className={`btn btn-sm ${p === page ? 'btn-default' : 'btn-outline'}`}
              disabled={loading}
              onClick={() => { if (p !== page) loadPage(p) }}
            >
              {p}
            </button>
          ))}
          <button
            className="btn btn-outline btn-sm"
            disabled={loading || page >= totalPages}
            onClick={() => loadPage(page + 1)}
          >
            Next
          </button>
        </div>
      </div>

      {modal?.kind === 'create' && (
        <UpgradeModal
          selection={modal.selection}
          defaultComponents={modal.defaultComponents}
          availableComponents={modal.availableComponents}
          onClose={closeModal}
        />
      )}
      {modal?.kind === 'progress' && (
        <UpgradeModal selection={[]} batchId={modal.batchId} onClose={closeModal} />
      )}
      {modal?.kind === 'resources' && (
        <ResourceModal
          sessions={modal.sessions}
          onClose={didApply => {
            setModal(null)
            if (didApply) setSelected(new Map())
            setLoading(true)
            void fetchPage(page)
          }}
        />
      )}
    </section>
  )
}
