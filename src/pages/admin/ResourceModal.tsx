import { useEffect, useMemo, useState } from 'react'
import { cpuMillicores, cpuOptions } from '@/lib/resourceCpu'
import { memoryMi, memoryOptions } from '@/lib/resourceMemory'
import {
  api,
  type AdminSessionResources,
  type ComponentVolume,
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
  currentValues: Array<{ cpuRequest: string; cpuLimit: string; memoryRequest: string; memoryLimit: string }>
  defaults: ResourceProfile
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

export function ResourceModal({ sessions, onClose }: Props) {
  const components = useMemo(() => selectedComponents(sessions), [sessions])
  const [rows, setRows] = useState<ResourceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')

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
          {loading ? <p className="p-muted">Loading current Deployment values…</p> : rows.map(row => (
            <div key={row.component} className="resource-card">
              <div style={{ marginBottom: 12 }}>
                <span style={{ fontWeight: 600 }}>{labels[row.component]}</span>
              </div>
              <div className="resource-fields">
                <label>
                  <span className="p-label">CPU request</span>
                  <Select disabled={applying} value={row.cpuRequest || undefined} onValueChange={value => update(row.component, { cpuRequest: value })}>
                    <SelectTrigger className="resource-select"><SelectValue placeholder={row.defaults.cpu_request} /></SelectTrigger>
                    <SelectContent className="resource-select-content">
                      {optionValues(row.cpuRequest, cpuOptions).map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </label>
                <label>
                  <span className="p-label">CPU limit</span>
                  <Select disabled={applying} value={row.cpuLimit || undefined} onValueChange={value => update(row.component, { cpuLimit: value })}>
                    <SelectTrigger className="resource-select"><SelectValue placeholder={row.defaults.cpu_limit} /></SelectTrigger>
                    <SelectContent className="resource-select-content">
                      {optionValues(row.cpuLimit, cpuOptions).map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </label>
                <label>
                  <span className="p-label">Memory request</span>
                  <Select
                    disabled={applying}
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
                    disabled={applying}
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
                </label>
                {row.volume && (
                  <label>
                    <span className="p-label">Storage capacity</span>
                    <Select
                      value={row.targetMi ? String(row.targetMi) : 'current'}
                      disabled={applying || row.volume.options.length === 0}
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
                <button type="button" disabled={applying} className="btn btn-outline btn-sm" style={{ marginTop: 12 }} onClick={() => update(row.component, {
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
          <button type="button" className="btn btn-ghost" onClick={() => onClose(false)} disabled={applying}>Cancel</button>
          <button type="button" className="btn btn-default" onClick={apply} disabled={loading || applying || !rows.some(row => hasChanged(row) || expansionTarget(row) !== undefined)}>
            {applying ? 'Applying…' : 'Validate and apply'}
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
      .map(response => response.resources.find(item => item.component === component))
      .filter(resource => resource !== undefined)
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
        cpuRequest: resource.desired.cpu_request,
        cpuLimit: resource.desired.cpu_limit,
        memoryRequest: resource.desired.memory_request,
        memoryLimit: resource.desired.memory_limit,
      })),
      defaults: first.defaults,
    }
  })
}
