import { useEffect, useMemo, useRef, useState } from 'react'
import { cpuMillicores, cpuOptions } from '@/lib/resourceCpu'
import { memoryMi, memoryOptions } from '@/lib/resourceMemory'
import {
  api,
  type AdminSessionResources,
  type ComponentVolume,
  type WorkloadUsage,
  type ResourceProfile,
  type UpgradeComponent,
} from '@/lib/api'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type ResourceSession = { id: string; mode: string }

interface Props {
  sessions: ResourceSession[]
  onClose: (didApply: boolean) => void
}

interface ResourceRow {
  component: UpgradeComponent
  cpuRequest: string
  cpuLimit: string
  memoryRequest: string
  memoryLimit: string
  volume?: ComponentVolume
  volumeError?: string
  targetMi?: number
  currentValues: Array<{ sessionId: string; liveLimit: string; cpuRequest: string; cpuLimit: string; memoryRequest: string; memoryLimit: string }>
  defaults: ResourceProfile
}

interface LimitReview {
  session: string
  component: UpgradeComponent
  current: string
  proposed: string
  peak?: number
  applyReduction: boolean
}

const labels: Record<UpgradeComponent, string> = {
  vta: 'VTA',
  mediator: 'Mediator',
  dids: 'DID Hosting',
  vtc: 'VTC',
  'trust-registry': 'Trust Registry',
}

const modeComponents: Record<string, UpgradeComponent[]> = {
  vta_only: ['vta'],
  full_stack: ['vta', 'mediator', 'dids', 'vtc'],
}

function selectedComponents(sessions: ResourceSession[]) {
  const selected = new Set<UpgradeComponent>()
  for (const session of sessions) {
    for (const component of modeComponents[session.mode] ?? []) selected.add(component)
  }
  return (['vta', 'mediator', 'dids', 'vtc'] as UpgradeComponent[])
    .filter(component => selected.has(component))
}

function optionValues(current: string, options: string[]) {
  return current && !options.includes(current) ? [current, ...options] : options
}

function pendingExpansion(volume?: ComponentVolume) {
  if (!volume) return false
  return memoryMi(volume.capacity) < memoryMi(volume.requested) ||
    volume.conditions?.some(condition => condition.type === 'FileSystemResizePending' && condition.status === 'True')
}

function expansionTarget(row: ResourceRow) {
  return row.targetMi ?? (row.volume && pendingExpansion(row.volume) ? memoryMi(row.volume.requested) : undefined)
}

function hasChanged(row: ResourceRow) {
  return row.currentValues.some(current => (
    row.cpuRequest !== current.cpuRequest
    || row.cpuLimit !== current.cpuLimit
    || row.memoryRequest !== current.memoryRequest
    || row.memoryLimit !== current.memoryLimit
  ))
}

function selectedResources(row: ResourceRow) {
  return {
    cpuRequest: row.cpuRequest || row.defaults.cpu_request,
    cpuLimit: row.cpuLimit || row.defaults.cpu_limit,
    memoryRequest: row.memoryRequest || row.defaults.memory_request,
    memoryLimit: row.memoryLimit || row.defaults.memory_limit,
  }
}

function usageSummary(row: ResourceRow, kind: 'cpu' | 'memory' | 'storage', usage?: WorkloadUsage) {
  if (!usage) return 'Loading usage…'
  if (kind === 'storage') {
    const used = usage.storage_used_bytes?.[row.currentValues[0].sessionId]?.[row.component]
    return used === undefined ? 'Used: No data' : `Used: ${(used / 2 ** 20).toFixed(1)} MiB`
  }
  const cpu = kind === 'cpu'
  const id = row.currentValues[0].sessionId
  const format = (value?: number) => value === undefined ? 'No data' :
    cpu ? `${(value * 1000).toFixed(1)}m` : `${(value / 2 ** 20).toFixed(1)} MiB`
  const p95 = usage[cpu ? 'cpu_p95_cores' : 'memory_p95_bytes']?.[id]?.[row.component]
  const peak = usage[cpu ? 'cpu_peak_cores' : 'memory_peak_bytes']?.[id]?.[row.component]
  return `7 days · P95 ${format(p95)} · Peak ${format(peak)}`
}

export function ResourceModal({ sessions, onClose }: Props) {
  const components = useMemo(() => selectedComponents(sessions), [sessions])
  const [rows, setRows] = useState<ResourceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [review, setReview] = useState<LimitReview[]>()
  const [checking, setChecking] = useState(false)

  const selection = sessions.length === 1 ? sessions[0].id : undefined
  const peakRequest = useRef<{ selection: string; result: Promise<WorkloadUsage> } | null>(null)
  const [history, setHistory] = useState<{ selection: string; usage: WorkloadUsage }>()
  useEffect(() => {
    if (!selection) return
    let active = true
    if (peakRequest.current?.selection !== selection) {
      const result = api.adminResourceUsage([selection])
      peakRequest.current = { selection, result }
    }
    const show = (usage: WorkloadUsage) => { if (active) setHistory({ selection, usage }) }
    peakRequest.current.result.then(show, () => show({}))
    return () => { active = false }
  }, [selection])

  useEffect(() => {
    let active = true
    Promise.all(sessions.map(session => api.adminSessionResources(session.id)))
      .then(async responses => {
        if (!active) return
        const inventory = responses.some(response => response.resources.some(item => item.component === 'trust-registry'))
          ? [...components, 'trust-registry' as const]
          : components
        const next = buildRows(responses, inventory, sessions.length > 1)
        if (sessions.length === 1) {
          await Promise.all(next.map(async row => {
            try {
              row.volume = await api.adminComponentVolume(sessions[0].id, row.component)
            } catch (err) {
              row.volumeError = String(err)
            }
          }))
        }
        if (active) setRows(next)
      })
      .catch(err => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load resources')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [components, sessions])

  function update(component: UpgradeComponent, change: Partial<ResourceRow>) {
    setRows(current => current.map(row => row.component === component
      ? { ...row, ...change }
      : row))
  }

  async function apply() {
    const changed = rows.filter(hasChanged)
    const expansions = rows.filter(row => expansionTarget(row) !== undefined)
    if (changed.length === 0 && expansions.length === 0) {
      setError('No resource changes to apply.')
      return
    }
    for (const row of changed) {
      const selected = selectedResources(row)
      const cpuRequest = cpuMillicores(selected.cpuRequest)
      const cpuLimit = cpuMillicores(selected.cpuLimit)
      if (!Number.isFinite(cpuRequest) || !Number.isFinite(cpuLimit) || cpuRequest < 10 || cpuLimit > 2000 || cpuRequest > cpuLimit) {
        setError(`${labels[row.component]} CPU request and limit must be between 10m and 2 cores, with request ≤ limit.`)
        return
      }
      const request = memoryMi(selected.memoryRequest)
      const limit = memoryMi(selected.memoryLimit)
      if (!Number.isFinite(request) || !Number.isFinite(limit) || request < 16 || limit > 1024) {
        setError(`${labels[row.component]} request and limit must be between 16Mi and 1Gi.`)
        return
      }
      if (request > limit) {
        setError(`${labels[row.component]} request cannot exceed its limit.`)
        return
      }
    }

    if (!review) {
      const reductions = changed.flatMap(row => row.currentValues
        .filter(current => memoryMi(row.memoryLimit) < memoryMi(current.liveLimit))
        .map(current => ({ session: current.sessionId, component: row.component,
          current: current.liveLimit, proposed: row.memoryLimit })))
      if (reductions.length) {
        setChecking(true)
        setError('')
        let peaks: WorkloadUsage['memory_peak_bytes'] = {}
        try {
          const result = selection && peakRequest.current?.selection === selection
            ? await peakRequest.current.result
            : await api.adminResourceUsage([...new Set(reductions.map(item => item.session))], true)
          peaks = result.memory_peak_bytes ?? {}
        } catch (err) {
          if (!(err instanceof Error && 'reason' in err && err.reason === 'memory_history_unavailable')) {
            setError(err instanceof Error ? err.message : 'Failed to preview memory limits')
            return
          }
        } finally {
          setChecking(false)
        }
        const warnings = reductions.map(item => ({
          ...item, peak: peaks[item.session]?.[item.component], applyReduction: false,
        })).filter(item => item.peak === undefined || item.peak > memoryMi(item.proposed) * 2 ** 20)
        if (warnings.length) {
          setReview(warnings)
          return
        }
      }
    }

    setApplying(true)
    setError('')
    try {
      for (const row of expansions) {
        try {
          const volume = await api.adminExpandComponentVolume(sessions[0].id, row.component, expansionTarget(row)!)
          update(row.component, { volume, targetMi: undefined })
        } catch (err) {
          setError(`${labels[row.component]} volume: ${err}`)
          return
        }
      }
      if (changed.length === 0) {
        onClose(true)
        return
      }
      const keepLimits: Record<string, UpgradeComponent[]> = {}
      for (const item of review ?? []) {
        if (!item.applyReduction) (keepLimits[item.session] ??= []).push(item.component)
      }
      const response = await api.adminApplySessionResources(
        sessions.map(session => session.id),
        changed.map(row => {
          const selected = selectedResources(row)
          return {
            component: row.component,
            cpu_request: selected.cpuRequest,
            cpu_limit: selected.cpuLimit,
            memory_request: selected.memoryRequest,
            memory_limit: selected.memoryLimit,
          }
        }),
        keepLimits,
      )
      const failures = response.results.filter(result => result.status !== 'applied')
      if (failures.length > 0) {
        setError(failures.map(result => `${result.session_id}/${result.component}: ${result.error}`).join('\n'))
        return
      }
      onClose(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply resources')
    } finally {
      setApplying(false)
    }
  }

  const usage = history && history.selection === selection ? history.usage : undefined
  const busy = applying || checking
  return (
    <div className="p-overlay">
      <div className="p-dialog" style={{ maxWidth: 760 }}>
        <div className="dialog-header">
          <h3 className="dialog-title">Workload resources</h3>
          <p className="dialog-desc">
            {sessions.length === 1 ? sessions[0].id : `${sessions.length} selected sessions`}
          </p>
        </div>
        <div className="dialog-body">
          {review ? (
            <section className="resource-review" aria-label="Review memory limit reductions">
              <h4>Review memory limit reductions</h4>
              <p>These workloads will keep their current memory limits unless you select them below.</p>
              {review.map((item, index) => (
                <div className="resource-card resource-review-row" key={item.session + '/' + item.component}>
                  <strong>{item.session} · {labels[item.component]}</strong>
                  <dl>
                    <div><dt>Current limit</dt><dd>{item.current}</dd></div>
                    <div><dt>Proposed limit</dt><dd>{item.proposed}</dd></div>
                    <div><dt>7-day peak</dt><dd>{item.peak === undefined ? 'Insufficient data' : `${(item.peak / 2 ** 20).toFixed(1)} MiB`}</dd></div>
                  </dl>
                  <label>
                    <input type="checkbox" disabled={busy} checked={item.applyReduction}
                      onChange={event => setReview(review.map((entry, i) => i === index ? { ...entry, applyReduction: event.target.checked } : entry))} />
                    Lower memory limit to {item.proposed}
                  </label>
                </div>
              ))}
            </section>
          ) : loading ? <p className="p-muted">Loading current Deployment values…</p> : rows.map(row => (
            <div key={row.component} className="resource-card">
              <div style={{ marginBottom: 12 }}>
                <span style={{ fontWeight: 600 }}>{labels[row.component]}</span>
              </div>
              <div className="resource-fields resource-usage-fields">
                <label>
                  <span className="p-label">CPU request</span>
                  <Select disabled={busy} value={row.cpuRequest || undefined} onValueChange={value => update(row.component, { cpuRequest: value })}>
                    <SelectTrigger className="resource-select"><SelectValue placeholder={row.defaults.cpu_request} /></SelectTrigger>
                    <SelectContent className="resource-select-content">
                      {optionValues(row.cpuRequest, cpuOptions).map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </label>
                <label>
                  <span className="p-label">CPU limit</span>
                  <Select disabled={busy} value={row.cpuLimit || undefined} onValueChange={value => update(row.component, { cpuLimit: value })}>
                    <SelectTrigger className="resource-select"><SelectValue placeholder={row.defaults.cpu_limit} /></SelectTrigger>
                    <SelectContent className="resource-select-content">
                      {optionValues(row.cpuLimit, cpuOptions).map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {selection && <span className="p-muted text-xs">{usageSummary(row, 'cpu', usage)}</span>}
                </label>
                <label>
                  <span className="p-label">Memory request</span>
                  <Select
                    disabled={busy}
                    value={row.memoryRequest || undefined}
                    onValueChange={value => update(row.component, { memoryRequest: value })}
                  >
                    <SelectTrigger className="resource-select">
                      <SelectValue placeholder={row.defaults.memory_request} />
                    </SelectTrigger>
                    <SelectContent className="resource-select-content">
                      {optionValues(row.memoryRequest, memoryOptions).map(value => (
                        <SelectItem key={value} value={value}>{value}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
                <label>
                  <span className="p-label">Memory limit</span>
                  <Select
                    disabled={busy}
                    value={row.memoryLimit || undefined}
                    onValueChange={value => update(row.component, { memoryLimit: value })}
                  >
                    <SelectTrigger className="resource-select">
                      <SelectValue placeholder={row.defaults.memory_limit} />
                    </SelectTrigger>
                    <SelectContent className="resource-select-content">
                      {optionValues(row.memoryLimit, memoryOptions).map(value => (
                        <SelectItem key={value} value={value}>{value}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selection && <span className="p-muted text-xs">{usageSummary(row, 'memory', usage)}</span>}
                </label>
                {row.volume && (
                  <label>
                    <span className="p-label">Storage capacity</span>
                    <Select
                      value={row.targetMi ? String(row.targetMi) : 'current'}
                      disabled={busy || row.volume.options.length === 0}
                      onValueChange={value => update(row.component, { targetMi: value === 'current' ? undefined : Number(value) })}
                    >
                      <SelectTrigger className="resource-select" aria-label={`${labels[row.component]} storage capacity`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="resource-select-content">
                        <SelectGroup>
                          <SelectItem value="current">{row.volume.requested}</SelectItem>
                          {row.volume.options.map(option => (
                            <SelectItem key={option.mi} value={String(option.mi)}>{option.label}</SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    <span className="p-muted text-xs">{usageSummary(row, 'storage', usage)}</span>
                    {pendingExpansion(row.volume) && (
                      <p className="p-muted text-xs" role="status">
                        Expanding from {row.volume.capacity} to {row.volume.requested}.
                        {' '}{applying ? 'Waiting for expansion to finish.' : 'Apply to finish the expansion.'}
                      </p>
                    )}
                  </label>
                )}
                {row.volumeError && <p role="alert">Could not load storage capacity: {row.volumeError}</p>}
              </div>
              {sessions.length === 1 && (
                <button type="button" disabled={busy} className="btn btn-outline btn-sm" style={{ marginTop: 12 }} onClick={() => update(row.component, {
                  cpuRequest: row.defaults.cpu_request,
                  cpuLimit: row.defaults.cpu_limit,
                  memoryRequest: row.defaults.memory_request,
                  memoryLimit: row.defaults.memory_limit,
                })}>Set to Default</button>
              )}
            </div>
          ))}
          <div className="p-alert alert-warning">
            <p className="alert-title">Applying these changes may briefly interrupt the affected workloads.</p>
          </div>
          {error && <p style={{ whiteSpace: 'pre-wrap', margin: 0, fontSize: 13, color: 'var(--destructive)' }}>{error}</p>}
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn btn-ghost" onClick={() => review ? setReview(undefined) : onClose(false)} disabled={busy}>{review ? 'Back' : 'Cancel'}</button>
          <button type="button" className="btn btn-default" onClick={apply} disabled={loading || busy || !rows.some(row => hasChanged(row) || expansionTarget(row) !== undefined)}>
            {checking ? 'Checking memory usage…' : applying ? 'Applying…' : review ? 'Apply reviewed changes' : 'Validate and apply'}
          </button>
        </div>
      </div>
    </div>
  )
}

function buildRows(
  responses: AdminSessionResources[],
  components: UpgradeComponent[],
  usesDefaultBaseline: boolean,
): ResourceRow[] {
  return components.map(component => {
    const resources = responses
      .flatMap(response => response.resources.filter(item => item.component === component)
        .map(item => ({ ...item, sessionId: response.session_id })))
    const first = resources[0]
    if (!first) {
      throw new Error(`Missing ${component} resource data`)
    }
    const memoryRequest = usesDefaultBaseline
      ? first.defaults.memory_request
      : first.desired.memory_request
    const memoryLimit = usesDefaultBaseline
      ? first.defaults.memory_limit
      : first.desired.memory_limit
    const cpuRequest = usesDefaultBaseline
      ? first.defaults.cpu_request
      : first.desired.cpu_request
    const cpuLimit = usesDefaultBaseline
      ? first.defaults.cpu_limit
      : first.desired.cpu_limit
    return {
      component,
      cpuRequest,
      cpuLimit,
      memoryRequest,
      memoryLimit,
      currentValues: resources.map(resource => ({
        sessionId: resource.sessionId,
        liveLimit: resource.actual.memory_limit,
        cpuRequest: resource.desired.cpu_request,
        cpuLimit: resource.desired.cpu_limit,
        memoryRequest: resource.desired.memory_request,
        memoryLimit: resource.desired.memory_limit,
      })),
      defaults: first.defaults,
    }
  })
}
