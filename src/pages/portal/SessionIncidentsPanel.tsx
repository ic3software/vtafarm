import { useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, Download, RefreshCw, TriangleAlert } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { api, type Incident, type IncidentListOptions, type IncidentStatus } from '@/lib/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { formatBytes } from '@/lib/resourceStorage'

const PAGE_SIZE = 10

type RangeFilter = IncidentListOptions['range']
type StatusFilter = IncidentStatus | 'all'

function rangeFromQuery(value: string | null): RangeFilter {
  return value === '7d' || value === '30d' || value === 'all' ? value : '24h'
}

function statusFromQuery(value: string | null): StatusFilter {
  return value === 'firing' || value === 'resolved' ? value : 'all'
}

function pageFromQuery(value: string | null): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1
}

const componentLabels: Record<Incident['component'], string> = {
  vta: 'VTA',
  mediator: 'Mediator',
  dids: 'DID Hosting',
  vtc: 'VTC',
  'trust-registry': 'Trust Registry',
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} sec`
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} min`
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.ceil((seconds % 3600) / 60)
  return minutes > 0 ? `${hours} hr ${minutes} min` : `${hours} hr`
}

function incidentDuration(incident: Incident): string {
  if (incident.status === 'firing') return 'Ongoing'
  return incident.downtime_seconds !== undefined ? formatDuration(incident.downtime_seconds) : 'Resolved'
}

type SessionIncidentsPanelProps = { sessionId: string } & (
  | { admin: true; unreadCount?: never; onIncidentsRead?: never }
  | { admin?: false; unreadCount: number; onIncidentsRead: (count: number) => void }
)

export function SessionIncidentsPanel({ sessionId, admin = false, unreadCount, onIncidentsRead }: SessionIncidentsPanelProps) {
  const requestSequence = useRef(0)
  const [searchParams, setSearchParams] = useSearchParams()
  const range = rangeFromQuery(searchParams.get('range'))
  const status = statusFromQuery(searchParams.get('status'))
  const page = pageFromQuery(searchParams.get('page'))
  const queryKey = `${sessionId}:${range}:${status}:${page}`
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [markingRead, setMarkingRead] = useState<'selected' | 'all' | null>(null)
  const loading = loadedQuery !== queryKey

  useEffect(() => {
    const requestId = ++requestSequence.current
    api.sessionIncidents(sessionId, {
      range,
      status: status === 'all' ? undefined : status,
      page,
      limit: PAGE_SIZE,
    }, admin).then(result => {
      if (requestId !== requestSequence.current) return
      setIncidents(result.incidents)
      setTotal(result.total ?? result.incidents.length)
      setTotalPages(result.total_pages ?? (result.incidents.length > 0 ? 1 : 0))
      setSelectedIds(new Set())
      setError('')
    }).catch(cause => {
      if (requestId === requestSequence.current) {
        setError(cause instanceof Error ? cause.message : 'Could not load incidents')
      }
    }).finally(() => {
      if (requestId === requestSequence.current) setLoadedQuery(queryKey)
    })
  }, [admin, page, queryKey, range, sessionId, status])

  async function refresh() {
    const requestId = ++requestSequence.current
    setRefreshing(true)
    setError('')
    try {
      const result = await api.sessionIncidents(sessionId, {
        range,
        status: status === 'all' ? undefined : status,
        page,
        limit: PAGE_SIZE,
      }, admin)
      if (requestId !== requestSequence.current) return
      setIncidents(result.incidents)
      setTotal(result.total ?? result.incidents.length)
      setTotalPages(result.total_pages ?? (result.incidents.length > 0 ? 1 : 0))
      setSelectedIds(new Set())
    } catch (cause) {
      if (requestId === requestSequence.current) {
        setError(cause instanceof Error ? cause.message : 'Could not load incidents')
      }
    } finally {
      setRefreshing(false)
    }
  }

  async function markRead(incident: Incident) {
    try {
      const updated = await api.markSessionIncidentRead(sessionId, incident.id, true)
      setIncidents(current => current.map(item => item.id === updated.id ? updated : item))
      setSelectedIds(current => {
        const next = new Set(current)
        next.delete(incident.id)
        return next
      })
      onIncidentsRead?.(1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the incident')
    }
  }

  function toggleSelection(incidentId: string, selected: boolean) {
    setSelectedIds(current => {
      const next = new Set(current)
      if (selected) next.add(incidentId)
      else next.delete(incidentId)
      return next
    })
  }

  async function markSelectedRead() {
    const incidentIds = Array.from(selectedIds)
    if (incidentIds.length === 0) return
    setMarkingRead('selected')
    setError('')
    try {
      const result = await api.markSessionIncidentsRead(sessionId, { incident_ids: incidentIds })
      const selected = new Set(incidentIds)
      const readAt = new Date().toISOString()
      setIncidents(current => current.map(incident => selected.has(incident.id) ? { ...incident, read_at: incident.read_at ?? readAt } : incident))
      setSelectedIds(new Set())
      onIncidentsRead?.(result.updated)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark selected incidents read')
    } finally {
      setMarkingRead(null)
    }
  }

  async function markAllRead() {
    setMarkingRead('all')
    setError('')
    try {
      const result = await api.markSessionIncidentsRead(sessionId, { all: true })
      const readAt = new Date().toISOString()
      setIncidents(current => current.map(incident => ({ ...incident, read_at: incident.read_at ?? readAt })))
      setSelectedIds(new Set())
      onIncidentsRead?.(result.updated)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark all incidents read')
    } finally {
      setMarkingRead(null)
    }
  }

  async function downloadLogs(incident: Incident) {
    setDownloading(incident.id)
    setError('')
    try {
      await api.exportSessionIncidentLogs(sessionId, incident.id, admin)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not download related logs')
    } finally {
      setDownloading(null)
    }
  }

  function updateRange(value: RangeFilter) {
    setError('')
    const next = new URLSearchParams(searchParams)
    if (value === '24h') next.delete('range')
    else next.set('range', value)
    next.delete('page')
    setSearchParams(next)
  }

  function updateStatus(value: StatusFilter) {
    setError('')
    const next = new URLSearchParams(searchParams)
    if (value === 'all') next.delete('status')
    else next.set('status', value)
    next.delete('page')
    setSearchParams(next)
  }

  function updatePage(nextPage: number) {
    setError('')
    const next = new URLSearchParams(searchParams)
    if (nextPage <= 1) next.delete('page')
    else next.set('page', String(nextPage))
    setSearchParams(next)
  }

  const firstRecord = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const lastRecord = Math.min(page * PAGE_SIZE, total)
  const unreadPageIds = incidents.filter(incident => !incident.read_at).map(incident => incident.id)
  const allPageSelected = unreadPageIds.length > 0 && unreadPageIds.every(incidentId => selectedIds.has(incidentId))
  const somePageSelected = unreadPageIds.some(incidentId => selectedIds.has(incidentId))

  return (
    <div className="flex flex-col gap-[16px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" aria-label="Incident filters">
          <div className="w-44">
            <Select value={range} onValueChange={value => updateRange(value as RangeFilter)}>
              <SelectTrigger size="sm" aria-label="Time range">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="24h">Past 24 hours</SelectItem>
                  <SelectItem value="7d">Past 7 days</SelectItem>
                  <SelectItem value="30d">Past 30 days</SelectItem>
                  <SelectItem value="all">All time</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Select value={status} onValueChange={value => updateStatus(value as StatusFilter)}>
              <SelectTrigger size="sm" aria-label="Incident status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="firing">Active</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!admin && selectedIds.size > 0 && (
            <>
              <span className="text-sm text-muted-foreground">{selectedIds.size} selected</span>
              <Button size="sm" onClick={() => void markSelectedRead()} disabled={markingRead !== null}>
                <CheckCheck data-icon="inline-start" />
                {markingRead === 'selected' ? 'Marking read…' : 'Mark selected as read'}
              </Button>
            </>
          )}
          {!admin && <Button
            size="sm"
            variant="outline"
            onClick={() => void markAllRead()}
            disabled={markingRead !== null || loading || unreadCount === 0}
          >
            <CheckCheck data-icon="inline-start" />
            {markingRead === 'all' ? 'Marking all read…' : 'Mark all as read'}
          </Button>}
          <Button size="sm" variant="outline" onClick={() => void refresh()} disabled={refreshing || loading || markingRead !== null}>
            <RefreshCw data-icon="inline-start" className={refreshing ? 'animate-spin' : undefined} />
            Refresh
          </Button>
        </div>
      </div>

      {error && !loading && (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertTitle>Incident data is unavailable</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading ? (
        <div className="flex flex-col gap-2" aria-label="Loading incidents">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : incidents.length === 0 && !error ? (
        <Card>
          <CardContent>
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon"><CheckCircle2 /></EmptyMedia>
                <EmptyTitle>No incidents match these filters</EmptyTitle>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent role="region" aria-label="Incident list" tabIndex={0} className="overflow-x-auto p-0 focus-visible:-outline-offset-2">
            <table className="p-table">
              <thead>
                <tr>
                  {!admin && <th scope="col">
                    <Checkbox
                      aria-label="Select all unread incidents on this page"
                      checked={allPageSelected ? true : somePageSelected ? 'indeterminate' : false}
                      disabled={unreadPageIds.length === 0 || markingRead !== null}
                      onCheckedChange={checked => {
                        const selected = checked === true
                        setSelectedIds(current => {
                          const next = new Set(current)
                          for (const incidentId of unreadPageIds) {
                            if (selected) next.add(incidentId)
                            else next.delete(incidentId)
                          }
                          return next
                        })
                      }}
                    />
                  </th>}
                  <th scope="col">Incident</th>
                  <th scope="col">Measurement</th>
                  <th scope="col">Started</th>
                  <th scope="col">Resolved</th>
                  <th scope="col">Duration</th>
                  <th scope="col">Status</th>
                  <th scope="col">Logs</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map(incident => {
                  const firing = incident.status === 'firing'
                  const throttled = incident.type === 'cpu_throttled'
                  const unread = !admin && !incident.read_at
                  const selected = selectedIds.has(incident.id)
                  const summary = (
                    <span className="flex w-64 items-center gap-3">
                      <span className="shrink-0" title={`${incident.severity} incident`}>
                        {incident.severity === 'critical'
                          ? <TriangleAlert data-icon="inline-start" className={cn(!unread && 'size-4', 'text-destructive')} />
                          : <Bell data-icon="inline-start" className={cn(!unread && 'size-4', 'text-muted-foreground')} />}
                      </span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className={cn(!throttled && 'truncate', unread ? 'font-semibold' : 'font-medium')}>{incident.title}</span>
                          {unread && <Badge variant="secondary">Unread</Badge>}
                        </span>
                        <span className="text-xs font-normal text-muted-foreground">{componentLabels[incident.component]}</span>
                      </span>
                    </span>
                  )
                  return (
                    <tr key={incident.id} className={selected ? 'bg-muted/50' : unread ? 'bg-muted/30' : undefined}>
                      {!admin && <td>
                        <Checkbox
                          aria-label={`Select ${incident.title}`}
                          checked={selected}
                          disabled={!unread || markingRead !== null}
                          onCheckedChange={checked => toggleSelection(incident.id, checked === true)}
                        />
                      </td>}
                      <td>
                        {unread ? (
                          <Button
                            variant="ghost"
                            className="h-auto min-w-0 justify-start border-0 p-0! text-left whitespace-normal"
                            onClick={() => void markRead(incident)}
                            aria-label={`Mark ${incident.title} as read`}
                          >
                            {summary}
                          </Button>
                        ) : summary}
                        {(incident.storage || throttled) && (
                          <p className={cn('mt-1 max-w-64 text-xs text-muted-foreground', throttled && 'ml-7')}>{incident.message}</p>
                        )}
                      </td>
                      <td className="tabular-nums">
                        <strong>
                          {incident.usage_percent !== undefined
                            ? `${incident.usage_percent.toFixed(1)}%${throttled ? ' throttled' : ''}`
                            : '—'}
                        </strong>
                        {incident.storage && (
                          <dl aria-label="Storage at the time of the alert" className="mt-1 grid grid-cols-[auto_auto] gap-x-3 whitespace-nowrap text-xs">
                            <dt>Requested</dt><dd className="text-right">{formatBytes(incident.storage.requested_bytes)}</dd>
                            <dt>Usable</dt><dd className="text-right">{formatBytes(incident.storage.used_bytes + incident.storage.available_bytes)}</dd>
                            <dt>Used</dt><dd className="text-right">{formatBytes(incident.storage.used_bytes)}</dd>
                            <dt>Remaining</dt><dd className="text-right">{formatBytes(incident.storage.available_bytes)}</dd>
                          </dl>
                        )}
                      </td>
                      <td className="whitespace-nowrap">{formatDate(incident.started_at)}</td>
                      <td className="whitespace-nowrap">{incident.resolved_at ? formatDate(incident.resolved_at) : '—'}</td>
                      <td className="whitespace-nowrap font-medium">{incidentDuration(incident)}</td>
                      <td>
                        <Badge variant={firing ? 'destructive' : 'outline'}>
                          {!firing && <CheckCircle2 data-icon="inline-start" />}
                          {firing ? 'Active' : 'Resolved'}
                        </Badge>
                      </td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Download logs for ${incident.title}`}
                          onClick={() => void downloadLogs(incident)}
                          disabled={downloading === incident.id}
                        >
                          <Download data-icon="inline-start" />
                          {downloading === incident.id ? 'Preparing…' : 'Download logs'}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
          <CardFooter className="flex flex-wrap justify-between gap-3 bg-transparent px-4 py-3 text-sm text-muted-foreground">
            <span>Showing {firstRecord}–{lastRecord} of {total}</span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                aria-label="Previous incident page"
                disabled={page <= 1}
                onClick={() => updatePage(Math.max(1, page - 1))}
              >
                <ChevronLeft data-icon="inline-start" />
                Previous
              </Button>
              <span className="min-w-20 text-center text-foreground">Page {page} of {Math.max(totalPages, 1)}</span>
              <Button
                size="sm"
                variant="outline"
                aria-label="Next incident page"
                disabled={page >= totalPages}
                onClick={() => updatePage(page + 1)}
              >
                Next
                <ChevronRight data-icon="inline-end" />
              </Button>
            </div>
          </CardFooter>
        </Card>
      )}
    </div>
  )
}
