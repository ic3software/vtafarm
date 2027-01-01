import { useEffect, useState } from 'react'
import { Bell, CheckCheck, CheckCircle2, ChevronLeft, ChevronRight, Download, RefreshCw, TriangleAlert } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { api, type Incident, type MarkIncidentsReadInput } from '@/lib/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { formatBytes } from '@/lib/resourceStorage'
import { incidentFilters, withIncidentFilters, type IncidentFilters } from './incidentFilters'

const PAGE_SIZE = 10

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

type SessionIncidentsPanelProps = {
  sessionId: string
  access: 'admin' | 'owner' | 'platform'
  unreadCount: number
  refreshUnreadCount: (markedRead?: number) => void
}

export function SessionIncidentsPanel({ sessionId, access, unreadCount, refreshUnreadCount }: SessionIncidentsPanelProps) {
  const admin = access !== 'owner'
  const canMarkRead = access !== 'admin'
  const [searchParams, setSearchParams] = useSearchParams()
  const { range, status, unread: unreadOnly, page } = incidentFilters(searchParams)
  const queryKey = `${sessionId}:${range}:${status}:${unreadOnly}:${page}`
  const [revision, setRevision] = useState(0)
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [markingRead, setMarkingRead] = useState<'single' | 'selected' | 'all' | null>(null)
  const loading = loadedQuery !== queryKey

  useEffect(() => {
    let active = true
    api.sessionIncidents(sessionId, {
      range, status, unread: unreadOnly, page, limit: PAGE_SIZE,
    }, admin).then(result => {
      if (!active) return
      const pages = result.total_pages ?? (result.incidents.length > 0 ? 1 : 0)
      // Reading the last unread item on a page can remove that page.
      const lastPage = Math.max(1, pages)
      if (page > lastPage) {
        setSearchParams(withIncidentFilters(searchParams, { page: lastPage }), { replace: true })
        return
      }
      setIncidents(result.incidents)
      setTotal(result.total ?? result.incidents.length)
      setTotalPages(pages)
      setSelectedIds(new Set())
      setError('')
    }).catch(cause => {
      if (!active) return
      setIncidents([])
      setSelectedIds(new Set())
      setError(cause instanceof Error ? cause.message : 'Could not load incidents')
    }).finally(() => {
      if (active) {
        setLoadedQuery(queryKey)
        setRefreshing(false)
      }
    })
    return () => { active = false }
  }, [admin, page, queryKey, range, revision, searchParams, sessionId, setSearchParams, status, unreadOnly])

  function refreshList() {
    setRefreshing(true)
    setError('')
    setRevision(current => current + 1)
  }

  function toggleSelection(incidentId: string, selected: boolean) {
    setSelectedIds(current => {
      const next = new Set(current)
      if (selected) next.add(incidentId)
      else next.delete(incidentId)
      return next
    })
  }

  async function markRead(target: Incident | 'selected' | 'all') {
    if (!canMarkRead || markingRead !== null || refreshing) return
    const single = typeof target !== 'string'
    const input: MarkIncidentsReadInput = target === 'all'
      ? { all: true }
      : { incident_ids: single ? [target.id] : Array.from(selectedIds) }
    setMarkingRead(single ? 'single' : target)
    setError('')
    try {
      const ids = new Set(input.incident_ids)
      if (access === 'owner' && single) {
        const updated = await api.markSessionIncidentRead(sessionId, target.id, true)
        setIncidents(current => current.map(item => item.id === updated.id ? updated : item))
        refreshUnreadCount(1)
      } else {
        const result = access === 'platform'
          ? await api.markPlatformStackIncidentsRead(input)
          : await api.markSessionIncidentsRead(sessionId, input)
        const readAt = new Date().toISOString()
        setIncidents(current => current.map(incident => input.all || ids.has(incident.id)
          ? { ...incident, read_at: incident.read_at ?? readAt }
          : incident))
        refreshUnreadCount(result.updated)
      }
      if (unreadOnly) refreshList()
      setSelectedIds(current => new Set([...current].filter(id => !input.all && !ids.has(id))))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not mark incidents read')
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

  function updateFilters(changes: Partial<IncidentFilters>) {
    setError('')
    setSelectedIds(new Set())
    setSearchParams(withIncidentFilters(searchParams, changes))
  }

  const hiddenUnread = unreadCount > 0 && (range !== 'all' || status !== undefined)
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
            <Select value={range} onValueChange={value => updateFilters({ range: value as IncidentFilters['range'] })}>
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
            <Select
              value={status ?? 'all'}
              onValueChange={value => updateFilters({ status: value === 'all' ? undefined : value as IncidentFilters['status'] })}
            >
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
          <label className="ml-2 flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={unreadOnly} onCheckedChange={checked => updateFilters({ unread: checked === true })} />
            Unread only
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canMarkRead && selectedIds.size > 0 && (
            <>
              <span className="text-sm text-muted-foreground">{selectedIds.size} selected</span>
              <Button size="sm" onClick={() => void markRead('selected')} disabled={markingRead !== null || refreshing || loading}>
                <CheckCheck data-icon="inline-start" />
                {markingRead === 'selected' ? 'Marking read…' : 'Mark selected as read'}
              </Button>
            </>
          )}
          {canMarkRead && <Button
            size="sm"
            variant="outline"
            title="Mark all incidents as read across all time ranges and statuses"
            onClick={() => void markRead('all')}
            disabled={markingRead !== null || refreshing || loading || unreadCount === 0}
          >
            <CheckCheck data-icon="inline-start" />
            {markingRead === 'all' ? 'Marking all read…' : 'Mark all as read'}
          </Button>}
          <Button size="sm" variant="outline" onClick={() => { refreshList(); refreshUnreadCount() }} disabled={refreshing || loading || markingRead !== null}>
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
      ) : incidents.length === 0 ? !error && (
        <Card>
          <CardContent>
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">{hiddenUnread ? <Bell /> : <CheckCircle2 />}</EmptyMedia>
                <EmptyTitle>No incidents match these filters</EmptyTitle>
                {hiddenUnread && (
                  <EmptyDescription>
                    {unreadCount} unread {unreadCount === 1 ? 'incident' : 'incidents'} outside {status ? 'these filters' : 'this time range'}.
                  </EmptyDescription>
                )}
              </EmptyHeader>
              {hiddenUnread && (
                <Button size="sm" variant="outline" onClick={() => updateFilters({ range: 'all', status: undefined, unread: true })}>
                  View unread incidents
                </Button>
              )}
            </Empty>
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent role="region" aria-label="Incident list" tabIndex={0} className="overflow-x-auto p-0 focus-visible:-outline-offset-2">
            <table className="p-table">
              <thead>
                <tr>
                  {canMarkRead && <th scope="col">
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
                  const storage = incident.storage
                  const usableBytes = storage ? storage.used_bytes + storage.available_bytes : 0
                  const usagePercent = incident.usage_percent ?? (storage && usableBytes > 0
                    ? 100 * storage.used_bytes / usableBytes
                    : undefined)
                  const unread = canMarkRead && !incident.read_at
                  const clickable = unread && markingRead === null && !refreshing
                  const selected = selectedIds.has(incident.id)
                  const summary = (
                    <span className="flex w-64 items-center gap-3">
                      <span className="relative shrink-0" title={unread ? undefined : `${incident.severity} incident`}>
                        {incident.severity === 'critical'
                          ? <TriangleAlert data-icon="inline-start" className={cn(!unread && 'size-4', 'text-destructive')} />
                          : <Bell data-icon="inline-start" className={cn(!unread && 'size-4', 'text-muted-foreground')} />}
                        {unread && <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-blue-600 ring-1 ring-background dark:bg-blue-400" />}
                      </span>
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className={cn('wrap-anywhere', unread ? 'font-semibold' : 'font-medium')}>{incident.title}</span>
                        <span className="text-xs font-normal text-muted-foreground">{componentLabels[incident.component]}</span>
                      </span>
                    </span>
                  )
                  return (
                    <tr
                      key={incident.id}
                      className={cn(selected ? 'bg-muted/50' : unread && 'bg-muted/30', clickable && 'cursor-pointer')}
                      title={clickable ? 'Mark as read' : undefined}
                      onClick={clickable ? event => {
                        if (event.target instanceof Element && event.target.closest('button, input, a, [role="checkbox"]')) return
                        void markRead(incident)
                      } : undefined}
                    >
                      {canMarkRead && <td>
                        <Checkbox
                          title="Select incident"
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
                            className="h-auto min-w-0 cursor-pointer justify-start border-0 p-0! text-left whitespace-normal hover:bg-transparent"
                            disabled={!clickable}
                            onClick={() => void markRead(incident)}
                            aria-label={`Mark ${incident.title} as read`}
                          >
                            {summary}
                          </Button>
                        ) : summary}
                        {throttled && (
                          <p className="mt-1 ml-7 max-w-64 text-xs text-muted-foreground">{incident.message}</p>
                        )}
                      </td>
                      <td className="tabular-nums">
                        {storage ? (
                          <div
                            className="flex flex-col gap-1 whitespace-nowrap"
                            title={[
                              `${formatBytes(usableBytes)} usable at the time of the alert`,
                              storage.requested_bytes !== undefined && `${formatBytes(storage.requested_bytes)} requested`,
                            ].filter(Boolean).join(' · ')}
                          >
                            <strong>{usagePercent !== undefined ? `${usagePercent.toFixed(1)}% used` : '—'}</strong>
                            <span className="text-xs text-muted-foreground">{formatBytes(storage.available_bytes)} left</span>
                          </div>
                        ) : (
                          <strong>
                            {incident.usage_percent !== undefined
                              ? `${incident.usage_percent.toFixed(1)}%${throttled ? ' throttled' : ''}`
                              : '—'}
                          </strong>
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
                          className="disabled:pointer-events-auto"
                          title="Download logs"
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
                onClick={() => updateFilters({ page: page - 1 })}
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
                onClick={() => updateFilters({ page: page + 1 })}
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
