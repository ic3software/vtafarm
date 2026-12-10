import { useState, useEffect } from 'react'
import {
  api,
  type ApiError,
  type SetupSession,
  type SessionUpgrade,
  type UpgradeBatchDetail,
  type UpgradeComponent,
  type UpgradeTaskStatus,
  type ImageOption,
} from '@/lib/api'
import { componentLabels, sessionComponents } from '@/lib/sessionComponents'
import { imageChangeDirection, imageLabel, imageTag } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { VersionChangeList } from '@/components/VersionChangeList'
import { useMaintenance } from '@/contexts/maintenance'

const imageSelectContentStyle = { maxHeight: 'min(18rem, var(--radix-select-content-available-height))' }
const componentLabelStyle = { flex: '0 0 90px' }

function currentImage(session: SetupSession, component: UpgradeComponent): string {
  if (component === 'vta') return session.vta_image ?? ''
  if (component === 'mediator') return session.mediator_image ?? ''
  if (component === 'trust-registry') return session.trust_registry_image ?? session.trust_registry?.image ?? ''
  if (component === 'dids') return session.dids_image ?? ''
  return session.vtc_image ?? ''
}

function taskBadge(status: UpgradeTaskStatus) {
  if (status === 'succeeded') return 'badge-success'
  if (status === 'failed' || status === 'rollback_failed') return 'badge-destructive'
  if (status === 'running' || status === 'rolling_back') return 'badge-default'
  if (status === 'skipped' || status === 'rolled_back') return 'badge-warning'
  return 'badge-secondary'
}

interface ComponentRow {
  images: ImageOption[]
  unavailable?: string
}

const activeUpgrade = (u: SessionUpgrade | null): boolean => !!u && (
  u.status === 'running' || u.status === 'paused' || u.tasks.some(t => t.status === 'running' || t.status === 'rolling_back')
)

function upgradeErrorMessage(err: unknown) {
  const apiErr = err as ApiError
  if (apiErr.skipped?.length) {
    return apiErr.skipped.map(item => (
      `${item.component ? componentLabels[item.component] : item.session_id}: ${item.reason}`
    )).join('\n')
  }
  return err instanceof Error ? err.message : 'Request failed'
}

interface SessionVersionsCardProps {
  session: SetupSession
  /** Called when an upgrade reaches a terminal state, so the parent refetches the session's images. */
  onUpgraded: () => void
  /** Use the admin registry and batch-upgrade endpoints for sessions the current admin does not own. */
  admin?: boolean
}

type DisplayUpgrade = SessionUpgrade & { sharedBatch?: boolean }

function sessionUpgradeFromBatch(batch: UpgradeBatchDetail, sessionId: string): DisplayUpgrade {
  return {
    id: batch.id,
    sharedBatch: batch.tasks.some(task => task.session_id !== sessionId),
    status: batch.status,
    components: batch.components,
    created_at: batch.created_at,
    tasks: batch.tasks
      .filter(task => task.session_id === sessionId)
      .map(task => ({
        component: task.component,
        from_image: task.from_image,
        to_image: task.to_image,
        status: task.status,
        error_msg: task.error_msg,
        updated_at: task.updated_at,
      })),
  }
}

export function SessionVersionsCard({ session, onUpgraded, admin = false }: SessionVersionsCardProps) {
  const { state: maintenance } = useMaintenance()
  const maintenanceBlocked = !admin && maintenance?.enabled === true
  const [registryState, setRegistryState] = useState<{ active: boolean; image: string }>({ active: false, image: '' })
  useEffect(() => {
    if (session.mode !== 'full_stack') return
    const load = admin ? api.adminGetSessionTrustRegistry : api.getTrustRegistry
    const poll = () => { void load(session.id).then(state => setRegistryState({ active: state.state === 'active', image: state.image })).catch(() => {}) }
    poll()
    const interval = setInterval(poll, 5000)
    return () => clearInterval(interval)
  }, [admin, session.id, session.mode])
  const sessionImages = { ...session, trust_registry_image: registryState.image }
  const components = sessionComponents(session.mode, registryState.active)
  const [rows, setRows] = useState<Partial<Record<UpgradeComponent, ComponentRow>> | null>(null)
  const [selected, setSelected] = useState<Partial<Record<UpgradeComponent, string>>>({})
  const [upgrade, setUpgrade] = useState<DisplayUpgrade | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = activeUpgrade(upgrade)
  const paused = upgrade?.status === 'paused'
  const hasActiveTask = upgrade?.tasks.some(t => t.status === 'running' || t.status === 'rolling_back') === true

  // Load each component's registry tag list once, and pick up an upgrade
  // already in flight (e.g. after a page reload).
  useEffect(() => {
    let stopped = false
    Promise.all(components.map(component =>
      (admin ? api.adminListImages(component) : api.listImages(component))
        .then(images => ({ component, images, error: '' }))
        .catch((err: unknown) => ({
          component, images: [] as ImageOption[],
          error: err instanceof Error ? err.message : 'unavailable',
        })),
    )).then(results => {
      if (stopped) return
      const next: Partial<Record<UpgradeComponent, ComponentRow>> = {}
      for (const r of results) next[r.component] = { images: r.images, unavailable: r.error || undefined }
      setRows(next)
    })
    const loadCurrentUpgrade = admin
      ? api.listUpgrades().then(async batches => {
          const active = batches.filter(batch => batch.status === 'running' || batch.status === 'paused')
          for (const summary of active) {
            const detail = await api.getUpgrade(summary.id)
            if (detail.tasks.some(task => task.session_id === session.id)) {
              return sessionUpgradeFromBatch(detail, session.id)
            }
          }
          return null
        })
      : api.getSessionUpgrade(session.id)

    loadCurrentUpgrade
      .then(u => {
        if (stopped) return
        setUpgrade(u)
        setShowResult(activeUpgrade(u))
      })
      .catch(() => {})
    return () => { stopped = true }
    // Reload the inventory when optional Registry enablement completes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, admin, registryState.active])

  // Progress phase: poll until the upgrade reaches a terminal state.
  useEffect(() => {
    if (!active || !upgrade) return
    let stopped = false
    const timer = setInterval(() => {
      const request = admin
        ? api.getUpgrade(upgrade.id).then(batch => sessionUpgradeFromBatch(batch, session.id))
        : api.getSessionUpgrade(session.id)
      request
        .then(u => {
          if (stopped) return
          setUpgrade(u)
          if (!activeUpgrade(u)) onUpgraded()
        })
        .catch(() => {})
    }, 3000)
    return () => { stopped = true; clearInterval(timer) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.id, active, admin, upgrade?.id])

  const changes = components.flatMap(component => {
    const from = currentImage(sessionImages, component)
    const to = selected[component]
    return to && to !== from ? [{ component, from, to }] : []
  })

  function submit() {
    setBusy(true); setError('')
    const components = changes.map(c => ({ component: c.component, image: c.to }))
    const request = admin
      ? api.createUpgrade({ components, session_ids: [session.id] }).then(async result => {
          if (!result.id) throw new Error(result.skipped[0]?.reason ?? 'No eligible components to update')
          return sessionUpgradeFromBatch(await api.getUpgrade(result.id), session.id)
        })
      : api.createSessionUpgrade(session.id, components)
    request
      .then(u => {
        setUpgrade(u)
        setShowResult(true)
        setConfirming(false)
        setSelected({})
      })
      .catch(err => setError(upgradeErrorMessage(err)))
      .finally(() => setBusy(false))
  }

  async function actOnBatch(action: 'cancel' | 'resume') {
    if (!upgrade || upgrade.sharedBatch || maintenanceBlocked) return
    setBusy(true)
    setError('')
    try {
      let next: DisplayUpgrade | null
      if (admin) {
        const change = action === 'resume' ? api.resumeUpgrade : api.cancelUpgrade
        await change(upgrade.id)
        next = sessionUpgradeFromBatch(await api.getUpgrade(upgrade.id), session.id)
      } else {
        await api.changeSessionUpgrade(session.id, upgrade.id, action)
        next = await api.getSessionUpgrade(session.id)
      }
      setUpgrade(next)
      setShowResult(true)
      if (!activeUpgrade(next)) onUpgraded()
    } catch (err) {
      setError(upgradeErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function dismissResult() {
    setShowResult(false)
    setUpgrade(null)
    setSelected({})
    setError('')
  }

  const rollingBack = upgrade?.tasks.some(t => t.status === 'rolling_back')
  const failedTasks = upgrade?.tasks.filter(t => ['failed', 'rolled_back', 'rollback_failed'].includes(t.status)) ?? []

  return (
    <div className="p-card">
      <div className="card-header with-action">
        <h3 className="card-title">Versions</h3>
        {active && (
          <span className={`p-badge ${paused ? 'badge-warning' : 'badge-default'}`}>
            {(!paused || rollingBack) && <svg className="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} style={{ width: 11, height: 11 }}><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>}
            {rollingBack ? 'rolling back' : paused ? 'paused' : 'updating'}
          </span>
        )}
      </div>
      <div className="card-content p-col gap-12" style={{ paddingTop: 14 }} aria-busy={rows === null}>
        {showResult && upgrade ? (
          <>
            {upgrade.tasks.map(t => (
              <div key={t.component} className="p-row between center" style={{ gap: 10 }}>
                <span className="p-muted text-sm" style={componentLabelStyle}>{componentLabels[t.component]}</span>
                <span className="p-mono text-xs" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'right' }} title={`${t.from_image} → ${t.to_image}`}>
                  {imageTag(t.from_image)} → {imageTag(t.to_image)}
                </span>
                <span className={`p-badge ${taskBadge(t.status)}`}>{t.status.replaceAll('_', ' ')}</span>
              </div>
            ))}
            {rollingBack && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--destructive)' }}>
                Update failed. Restoring the previous version…
              </p>
            )}
            {!rollingBack && failedTasks.map(t => (
              <p key={t.component} className="text-xs" style={{ margin: 0, overflowWrap: 'anywhere' }}>
                {componentLabels[t.component]}: {t.status === 'rolled_back'
                  ? 'Update failed. Previous version restored.'
                  : t.status === 'rollback_failed'
                    ? 'Update and automatic rollback failed. Check the service immediately.'
                    : 'Update failed.'}
              </p>
            ))}
            {upgrade.status === 'completed' && (
              <p style={{ margin: 0, fontSize: 12, color: 'var(--success)' }}>{failedTasks.length ? 'Batch finished. Review the component results above.' : 'All components updated.'}</p>
            )}
            {upgrade.status === 'cancelled' && (
              <p className="text-xs" role="status">Batch cancelled. Any tasks already in progress finish normally.</p>
            )}
            {paused && (
              <p className="text-xs" style={{ margin: 0 }}>
                Upgrade paused after a failure. Review the error above, then resume the remaining tasks or cancel the batch.
              </p>
            )}
            {!upgrade.sharedBatch && (upgrade.status === 'running' || paused) && (
              <div className="p-row gap-8 wrap-flex">
                {paused && !hasActiveTask && (
                  <button className="btn btn-default btn-sm" disabled={busy || maintenanceBlocked} onClick={() => actOnBatch('resume')}>
                    {busy ? 'Working…' : 'Resume'}
                  </button>
                )}
                <button className="btn btn-outline btn-sm" disabled={busy || maintenanceBlocked} onClick={() => actOnBatch('cancel')}>
                  {busy ? 'Working…' : 'Cancel batch'}
                </button>
              </div>
            )}
            {error && <p role="alert" style={{ margin: 0, fontSize: 12, color: 'var(--destructive)', whiteSpace: 'pre-wrap' }}>{error}</p>}
            {!active && (
              <div>
                <button className="btn btn-outline btn-sm" onClick={dismissResult}>Done</button>
              </div>
            )}
          </>
        ) : rows === null ? (
          <>
            {components.map(component => (
              <div key={component} className="p-row between center" style={{ gap: 10 }}>
                <span className="p-muted text-sm" style={componentLabelStyle}>{componentLabels[component]}</span>
                <input
                  aria-label={`Loading ${componentLabels[component]} versions`}
                  className="p-input p-mono"
                  style={{ fontSize: 12, flex: 1, minWidth: 0 }}
                  placeholder="Loading versions…"
                  disabled
                />
              </div>
            ))}
            <div className="p-row center" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-default btn-sm" disabled>Update</button>
            </div>
          </>
        ) : (
          <>
            {components.map(component => {
              const row = rows[component]
              const current = currentImage(sessionImages, component)
              // Keep the running image selectable even if the registry no
              // longer lists it — choosing it back just means "no change".
              const options = row && !row.unavailable
                ? (current && !row.images.some(i => i.image === current)
                    ? [{ tag: imageTag(current), image: current }, ...row.images]
                    : row.images)
                : []
              return (
                <div key={component} className="p-row between center" style={{ gap: 10 }}>
                  <span className="p-muted text-sm" style={componentLabelStyle}>{componentLabels[component]}</span>
                  {!row || row.unavailable ? (
                    <span className="p-muted text-xs">{row?.unavailable ?? 'unavailable'}</span>
                  ) : (
                    <Select value={selected[component] ?? current}
                      onValueChange={image => { setSelected(prev => ({ ...prev, [component]: image })); setError('') }}>
                      <SelectTrigger className="w-full p-mono"
                        aria-label={`${componentLabels[component]} version`}
                        style={{ fontSize: 12, flex: 1, minWidth: 0 }}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper" align="start"
                        className="w-(--radix-select-trigger-width)" style={imageSelectContentStyle}>
                        {options.map(i => (
                          <SelectItem key={i.image} value={i.image} className="p-mono">
                            {imageLabel(i)}{i.image === current ? ' (current)' : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              )
            })}
            {error && <p style={{ margin: 0, fontSize: 12, color: 'var(--destructive)', whiteSpace: 'pre-wrap' }}>{error}</p>}
            <div className="p-row center" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-default btn-sm" disabled={maintenanceBlocked || changes.length === 0} onClick={() => setConfirming(true)} title={maintenanceBlocked ? 'Maintenance mode is active' : undefined}>
                Update
              </button>
            </div>
          </>
        )}
      </div>

      {/* Confirm overlay */}
      {confirming && (
        <div className="p-overlay">
          <div className="p-dialog">
            <div className="dialog-header">
              <h3 className="dialog-title">Change versions?</h3>
              <p className="dialog-desc">
                Each component restarts on its new image. If it fails to start, the previous image is restored automatically. Stored data is not rolled back.
              </p>
            </div>
            <div className="dialog-body">
              <VersionChangeList items={changes.map(({ component, from, to }) => {
                const dir = imageChangeDirection(rows?.[component]?.images ?? [], from, to)
                return {
                  key: component,
                  title: componentLabels[component],
                  badge: (
                    <span className={`p-badge ${dir === 'upgrade' ? 'badge-success' : dir === 'downgrade' ? 'badge-warning' : 'badge-secondary'}`}>
                      {dir}
                    </span>
                  ),
                  current: imageTag(from),
                  next: imageTag(to),
                }
              })} />
              {error && <p style={{ margin: 0, fontSize: 13, color: 'var(--destructive)', whiteSpace: 'pre-wrap' }}>{error}</p>}
            </div>
            <div className="dialog-footer">
              <button className="btn btn-ghost" disabled={busy} onClick={() => { setConfirming(false); setError('') }}>Cancel</button>
              <button className="btn btn-default" disabled={maintenanceBlocked || busy || changes.length === 0} onClick={submit}>
                {busy
                  ? <><svg className="spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} style={{ width: 14, height: 14 }}><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>Starting…</>
                  : `Update ${changes.length} component${changes.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
