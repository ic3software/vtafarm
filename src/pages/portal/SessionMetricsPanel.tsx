import { useEffect, useMemo, useState } from 'react'
import { Activity, AlertTriangle, CircleHelp, Gauge, MemoryStick, Network, RefreshCw } from 'lucide-react'
import { Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { useSearchParams } from 'react-router-dom'

import { api, type MetricsLiveSample, type MetricsMeta, type MetricsRange, type MetricsResponse, type MetricsScope, type MetricsSeries, type MetricsTarget } from '@/lib/api'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

type TimeChoice = 'live' | MetricsRange

const defaultLiveWindowSeconds = 5 * 60
const metricsRangeParam = 'metrics_range'

function timeChoiceFromQuery(value: string | null): TimeChoice {
  return value === 'live' || value === '1h' || value === '6h' || value === '24h' || value === '7d' || value === '30d'
    ? value
    : '1h'
}

const standardRanges: Array<{ value: TimeChoice; label: string }> = [
  { value: 'live', label: 'Live' },
  { value: '1h', label: '1h' },
  { value: '6h', label: '6h' },
  { value: '24h', label: '24h' },
  { value: '7d', label: '7d' },
]

const thirtyDayRange: { value: TimeChoice; label: string } = { value: '30d', label: '30d' }

const partialMetricsMessage = 'Some historical metrics are temporarily unavailable. Charts may be incomplete. Try again in a few minutes.'
const unavailableMetricsMessage = 'Metrics are temporarily unavailable. Try again in a few minutes.'

function displayMetricsError(error: string): string {
  const normalized = error.trim().toLowerCase()
  if (
    normalized === 'failed to fetch'
    || normalized.includes('rpc error')
    || normalized.includes('service is unable to handle request')
    || normalized.includes('service unavailable')
    || normalized.includes('metrics backend')
  ) return unavailableMetricsMessage
  return error || unavailableMetricsMessage
}

const componentLabels: Record<string, string> = {
  vta: 'VTA',
  mediator: 'Mediator',
  dids: 'DID Hosting',
  vtc: 'VTC',
  'trust-registry': 'Trust Registry',
}

const defaultJournalThreshold: Record<string, string> = {
  vta: '64 MiB',
  mediator: '64 MiB',
  dids: '64 MiB per store',
  vtc: '128 MiB',
}

const metricLabels: Record<string, string> = {
  cpu_usage_cores: 'Usage', cpu_requested_cores: 'Request', cpu_limit_cores: 'Limit',
  memory_working_set_bytes: 'Working set', memory_requested_bytes: 'Request', memory_limit_bytes: 'Limit',
  network_receive_bytes_per_second: 'Receive', network_transmit_bytes_per_second: 'Transmit',
  persistent_volume_used_bytes: 'Used', persistent_volume_capacity_bytes: 'Requested',
}

const metricColors: Record<string, string> = {
  cpu_usage_cores: 'var(--color-chart-1)',
  cpu_limit_cores: 'var(--color-muted-foreground)',
  memory_working_set_bytes: 'var(--color-chart-1)',
  memory_limit_bytes: 'var(--color-muted-foreground)',
  network_receive_bytes_per_second: 'var(--color-chart-1)',
  network_transmit_bytes_per_second: 'var(--color-chart-2)',
  persistent_volume_used_bytes: 'var(--color-chart-1)',
  persistent_volume_capacity_bytes: 'var(--color-muted-foreground)',
}

const referenceMetrics = new Set([
  'cpu_limit_cores',
  'memory_limit_bytes',
  'persistent_volume_capacity_bytes',
])

function formatBytes(value: number | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let scaled = Math.abs(value)
  let index = 0
  while (scaled >= 1024 && index < units.length - 1) { scaled /= 1024; index += 1 }
  return `${value < 0 ? '-' : ''}${scaled.toFixed(index > 1 ? 1 : 0)} ${units[index]}`
}

function formatAxisBytes(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
  let scaled = Math.abs(value)
  let index = 0
  while (scaled >= 1024 && index < units.length - 1) { scaled /= 1024; index += 1 }
  return `${value < 0 ? '-' : ''}${Math.round(scaled)} ${units[index]}`
}

function formatCores(value: number): string {
  if (Math.abs(value) >= 1) return `${Number(value.toFixed(2))} cores`
  const millicores = value * 1000
  const fractionDigits = Math.abs(millicores) < 1 ? 2 : Math.abs(millicores) < 10 ? 1 : 0
  return `${Number(millicores.toFixed(fractionDigits))}m`
}

function formatAxisCores(value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (Math.abs(value) >= 1) {
    const cores = Number(value.toFixed(Math.abs(value) < 10 ? 1 : 0))
    return `${cores} ${cores === 1 ? 'core' : 'cores'}`
  }
  const millicores = value * 1000
  return `${Number(millicores.toFixed(Math.abs(millicores) < 10 ? 1 : 0))}m`
}

function niceAxisStep(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value))
  const fraction = value / magnitude
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10
  return niceFraction * magnitude
}

function cpuAxisScale(maxCores: number): { max: number; ticks: number[] } {
  const maxMillicores = Math.max(1, maxCores * 1000)
  if (maxMillicores <= 1) return { max: 0.001, ticks: [0, 0.001] }
  const step = niceAxisStep(maxMillicores / 4)
  const intervalCount = Math.floor(maxMillicores / step)
  return {
    max: maxMillicores / 1000,
    ticks: Array.from({ length: intervalCount + 1 }, (_, index) => (index * step) / 1000),
  }
}

function latestSummary(series: MetricsSeries[]): Record<string, number> {
  const result: Record<string, number> = {}
  for (const item of series) {
    const point = item.points.at(-1)
    if (point) result[item.metric] = (result[item.metric] ?? 0) + point.value
  }
  return result
}

function trimLivePoints(points: MetricsSeries['points'], cutoff: number): MetricsSeries['points'] {
  const firstVisible = points.findIndex(point => point.timestamp >= cutoff)
  if (firstVisible < 0) return []
  return points.slice(Math.max(0, firstVisible - 1))
}

function mergeLive(current: MetricsResponse, sample: MetricsLiveSample, windowSeconds: number): MetricsResponse {
  const keyed = new Map(current.series.map(item => [`${item.metric}:${item.labels?.pod ?? ''}`, item]))
  for (const next of sample.series) {
    const key = `${next.metric}:${next.labels?.pod ?? ''}`
    const existing = keyed.get(key)
    if (!existing) {
      current.series.push(next)
      keyed.set(key, next)
      continue
    }
    for (const point of next.points) {
      if (existing.points.at(-1)?.timestamp !== point.timestamp) existing.points.push(point)
    }
  }
  const cutoff = sample.observed_at - windowSeconds
  for (const item of current.series) item.points = trimLivePoints(item.points, cutoff)
  const summary = { ...current.summary }
  delete summary.persistent_volume_available_bytes
  delete summary.persistent_volume_used_bytes
  delete summary.persistent_volume_capacity_bytes
  return {
    ...current,
    end: sample.observed_at,
    series: [...current.series],
    summary: { ...summary, ...latestSummary(sample.series) },
    warnings: sample.warnings,
  }
}

function metricRows(series: MetricsSeries[], metrics: string[]) {
  const rows = new Map<number, Record<string, number>>()
  for (const item of series.filter(candidate => metrics.includes(candidate.metric))) {
    for (const point of item.points) {
      const row = rows.get(point.timestamp) ?? { timestamp: point.timestamp }
      row[item.metric] = (row[item.metric] ?? 0) + point.value
      rows.set(point.timestamp, row)
    }
  }
  return [...rows.values()].sort((a, b) => a.timestamp - b.timestamp)
}

const tickIntervals: Record<TimeChoice, number> = {
  live: 75,
  '1h': 10 * 60,
  '6h': 30 * 60,
  '24h': 2 * 60 * 60,
  '7d': 12 * 60 * 60,
  '30d': 3 * 24 * 60 * 60,
}

function timeTicks([start, end]: [number, number], range: TimeChoice): number[] {
  const interval = tickIntervals[range]
  const timezoneOffset = new Date(start * 1000).getTimezoneOffset() * 60
  const first = Math.ceil((start - timezoneOffset) / interval) * interval + timezoneOffset
  const ticks: number[] = []
  for (let tick = first; tick <= end; tick += interval) ticks.push(tick)
  return ticks
}

function formatTimeTick(timestamp: number, range: TimeChoice): string {
  const date = new Date(timestamp * 1000)
  if (range === 'live') return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  if (range === '1h' || range === '6h') return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (range === '30d') return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
  if (date.getHours() === 0) return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
  if (range === '7d') return date.toLocaleTimeString([], { hour: 'numeric' })
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function MetricsSkeleton() {
  return (
    <>
      <div data-metrics-grid="summary" className="grid sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <Card data-metrics-card="summary" key={index}>
            <CardHeader><Skeleton className="h-3 w-20" /></CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-24" />
              {index < 3 && <Skeleton className="mt-1 h-3 w-28" />}
            </CardContent>
          </Card>
        ))}
      </div>
      <div data-metrics-grid="charts" className="grid">
        {Array.from({ length: 3 }, (_, index) => (
          <Card data-metrics-card="chart" key={index}>
            <CardHeader><Skeleton className="h-5 w-24" /></CardHeader>
            <CardContent><Skeleton className="h-64 w-full" /></CardContent>
          </Card>
        ))}
      </div>
    </>
  )
}

function MetricChart({ title, icon: Icon, series, metrics, valueFormatter, axisValueFormatter = valueFormatter, timeDomain, timeRange }: {
  title: string
  icon: typeof Gauge
  series: MetricsSeries[]
  metrics: string[]
  valueFormatter: (value: number) => string
  axisValueFormatter?: (value: number) => string
  timeDomain: [number, number]
  timeRange: TimeChoice
}) {
  const data = useMemo(() => {
    const rows = metricRows(series, metrics)
    if (timeRange !== 'live' || rows.length === 0) return rows
    const displayRows = [...rows]
    if (displayRows[0].timestamp > timeDomain[0]) {
      displayRows.unshift({ ...displayRows[0], timestamp: timeDomain[0], sampleTimestamp: displayRows[0].timestamp })
    }
    const lastRow = displayRows.at(-1)
    if (lastRow && lastRow.timestamp < timeDomain[1]) {
      displayRows.push({ ...lastRow, timestamp: timeDomain[1], sampleTimestamp: lastRow.sampleTimestamp ?? lastRow.timestamp })
    }
    return displayRows
  }, [series, metrics, timeDomain, timeRange])
  const ticks = useMemo(() => timeTicks(timeDomain, timeRange), [timeDomain, timeRange])
  const dataMax = Math.max(0, ...data.flatMap(row => metrics.map(metric => row[metric] ?? 0)))
  const isCpuChart = metrics.includes('cpu_usage_cores')
  const currentYMax = isCpuChart ? Math.max(0.001, dataMax * 1.08) : (dataMax > 0 ? dataMax * 1.08 : 1)
  const [yDomainMax, setYDomainMax] = useState(currentYMax)
  if (currentYMax > yDomainMax) setYDomainMax(currentYMax)
  const cpuScale = isCpuChart ? cpuAxisScale(yDomainMax) : null
  const axisDomainMax = cpuScale?.max ?? yDomainMax
  const yTicks = cpuScale?.ticks
  const config = Object.fromEntries(metrics.map(metric => [metric, { label: metricLabels[metric], color: metricColors[metric] }])) as ChartConfig
  return (
    <Card data-metrics-card="chart">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 [&_svg]:size-4 [&_svg]:shrink-0"><Icon aria-hidden="true" />{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? <p className="py-14 text-center text-sm text-muted-foreground">No samples in this range.</p> : (
          <ChartContainer config={config} className="h-64 w-full aspect-auto">
            <ComposedChart data={data} accessibilityLayer margin={{ left: 0, right: 16 }}>
              <CartesianGrid vertical={false} stroke="var(--muted-foreground)" strokeOpacity={0.45} />
              <XAxis
                dataKey="timestamp"
                type="number"
                domain={timeDomain}
                allowDataOverflow
                ticks={ticks}
                interval="preserveStartEnd"
                tickLine={false}
                axisLine={false}
                tickMargin={10}
                minTickGap={32}
                tickFormatter={value => formatTimeTick(Number(value), timeRange)}
              />
              <YAxis domain={[0, axisDomainMax]} ticks={yTicks} allowDataOverflow tickLine={false} axisLine={false} tickMargin={10} width={64} tickFormatter={value => axisValueFormatter(Number(value))} />
              <ChartTooltip content={<ChartTooltipContent
                labelFormatter={(_value, payload) => {
                  const timestamp = payload?.[0]?.payload?.sampleTimestamp ?? payload?.[0]?.payload?.timestamp
                  return typeof timestamp === 'number' ? new Date(timestamp * 1000).toLocaleString() : ''
                }}
                formatter={(value, name, item) => (
                  <div className="flex w-full items-center gap-2">
                    <span className="size-2 shrink-0 rounded-sm" style={{ backgroundColor: item.color }} />
                    <span className="flex flex-1 items-center justify-between gap-4">
                      <span className="font-medium" style={{ color: item.color }}>{String(name)}</span>
                      <span className="font-mono font-medium text-foreground tabular-nums">{valueFormatter(Number(value))}</span>
                    </span>
                  </div>
                )}
              />} />
              {metrics.map(metric => referenceMetrics.has(metric) ? (
                <Line key={metric} type="monotone" dataKey={metric} name={metricLabels[metric]} stroke={metricColors[metric]} strokeDasharray="6 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              ) : (
                <Area key={metric} type="monotone" dataKey={metric} name={metricLabels[metric]} stroke={metricColors[metric]} fill={metricColors[metric]} fillOpacity={0.08} strokeWidth={1.5} dot={false} isAnimationActive={false} />
              ))}
            </ComposedChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}

export function SessionMetricsPanel({ sessionId, admin = false }: { sessionId: string; admin?: boolean }) {
  const [meta, setMeta] = useState<MetricsMeta | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const [scope, setScope] = useState<Exclude<MetricsScope, 'pod'>>('component')
  const [component, setComponent] = useState('vta')
  const requestedTimeChoice = searchParams.get(metricsRangeParam)
  const queryTimeChoice = timeChoiceFromQuery(requestedTimeChoice)
  const timeChoice = queryTimeChoice === '30d' && meta && meta.retention_days < 30 ? '1h' : queryTimeChoice
  const [response, setResponse] = useState<MetricsResponse | null>(null)
  const [responseRequestKey, setResponseRequestKey] = useState<string | null>(null)
  const [settledRequestKey, setSettledRequestKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [liveNow, setLiveNow] = useState(() => Math.floor(Date.now() / 1000))
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    const request = admin ? api.adminSessionMetricsMeta(sessionId) : api.sessionMetricsMeta(sessionId)
    request.then(value => {
      if (!active) return
      setMeta(value)
      setComponent(value.components.includes('vta') ? 'vta' : (value.components[0] ?? 'vta'))
      setScope('component')
    }).catch(reason => {
      if (!active) return
      setError(reason instanceof Error ? reason.message : 'Could not load metrics')
      setLoading(false)
    })
    return () => { active = false }
  }, [admin, sessionId])

  const target = useMemo<MetricsTarget>(() => ({
    scope,
    ...(scope === 'component' ? { component } : {}),
  }), [scope, component])
  const requestKey = `${admin ? 'admin' : 'portal'}:${sessionId}:${timeChoice}:${scope}:${component}:${refreshKey}`
  const currentResponse = responseRequestKey === requestKey ? response : null
  const metricsLoading = loading || settledRequestKey !== requestKey

  useEffect(() => {
    const invalid = requestedTimeChoice !== null && timeChoiceFromQuery(requestedTimeChoice) !== requestedTimeChoice
    const nonCanonicalDefault = requestedTimeChoice === '1h'
    const unavailableThirtyDayRange = requestedTimeChoice === '30d' && meta !== null && meta.retention_days < 30
    if (!invalid && !nonCanonicalDefault && !unavailableThirtyDayRange) return
    const next = new URLSearchParams(searchParams)
    next.delete(metricsRangeParam)
    setSearchParams(next, { replace: true })
  }, [meta, requestedTimeChoice, searchParams, setSearchParams])

  useEffect(() => {
    if (!meta) return
    if (timeChoice !== 'live') {
      let active = true
      const request = admin
        ? api.adminSessionMetricsRange(sessionId, timeChoice, target)
        : api.sessionMetricsRange(sessionId, timeChoice, target)
      request.then(value => {
        if (!active) return
        setResponse(value)
        setResponseRequestKey(requestKey)
      }).catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load metrics')
      }).finally(() => {
        if (!active) return
        setSettledRequestKey(requestKey)
        setLoading(false)
      })
      return () => { active = false }
    }

    const liveURL = admin ? api.adminSessionMetricsLiveURL(sessionId, target) : api.sessionMetricsLiveURL(sessionId, target)
    let active = true
    const source = new EventSource(liveURL, { withCredentials: true })
    source.addEventListener('snapshot', event => {
      if (!active) return
      setResponse(JSON.parse((event as MessageEvent).data) as MetricsResponse)
      setResponseRequestKey(requestKey)
      setSettledRequestKey(requestKey)
      setError('')
      setLoading(false)
    })
    source.addEventListener('sample', event => {
      if (!active) return
      const sample = JSON.parse((event as MessageEvent).data) as MetricsLiveSample
      setResponse(current => current ? mergeLive(
        { ...current, series: current.series.map(item => ({ ...item, points: [...item.points] })) },
        sample,
        meta.live_window_seconds ?? defaultLiveWindowSeconds,
      ) : current)
      setError('')
    })
    source.addEventListener('problem', event => {
      if (!active) return
      const problem = JSON.parse((event as MessageEvent).data) as { message: string }
      setError(problem.message)
    })
    return () => {
      active = false
      source.close()
    }
  }, [admin, sessionId, meta, requestKey, timeChoice, target])

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && timeChoice === 'live') {
        const next = new URLSearchParams(searchParams)
        next.delete(metricsRangeParam)
        setSearchParams(next, { replace: true })
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [searchParams, setSearchParams, timeChoice])

  useEffect(() => {
    if (timeChoice !== 'live') return
    const updateClock = () => setLiveNow(Math.floor(Date.now() / 1000))
    updateClock()
    const interval = window.setInterval(updateClock, 1000)
    return () => window.clearInterval(interval)
  }, [timeChoice])

  if (!meta && loading) return <div className="metrics-root flex flex-col gap-5"><MetricsSkeleton /></div>
  if (!meta && error.trim().toLowerCase() === 'metrics are not configured') {
    return (
      <div className="metrics-root flex flex-col gap-5">
        <div data-metrics-toolbar><h2>Agent metrics</h2></div>
        <Card data-metrics-state="disabled">
          <CardContent>
            <Empty className="min-h-72">
              <EmptyHeader>
                <EmptyMedia variant="icon"><Activity /></EmptyMedia>
                <EmptyTitle>Monitoring is not enabled</EmptyTitle>
                <EmptyDescription>
                  {admin
                    ? 'Monitoring is not configured for this farm. Configure the metrics backend to view session metrics.'
                    : 'Monitoring has not been enabled by your administrator. Please contact your administrator for assistance.'}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </CardContent>
        </Card>
      </div>
    )
  }
  if (!meta) return <Alert variant="destructive"><AlertTriangle /><AlertTitle>Metrics unavailable</AlertTitle><AlertDescription>{displayMetricsError(error)}</AlertDescription></Alert>

  const summary = currentResponse?.summary ?? {}
  const requested = summary.persistent_volume_capacity_bytes
  const used = summary.persistent_volume_used_bytes
  const available = summary.persistent_volume_available_bytes
  const usableCapacity = used + available
  const journalThreshold = defaultJournalThreshold[target.component ?? '']
  const ready = summary.pod_ready ?? 0
  const restarts = summary.container_restarts_total ?? 0
  const cpuLimit = summary.cpu_limit_cores ?? 0
  const memoryLimit = summary.memory_limit_bytes ?? 0
  const selectedPodCount = scope === 'component'
    ? meta.pods.filter(item => item.component === component).length
    : meta.pods.length
  const availableRanges = meta.retention_days >= 30
    ? [...standardRanges, thirtyDayRange]
    : standardRanges
  const observedPodCount = new Set(currentResponse?.series.map(item => item.labels?.pod).filter(Boolean)).size
  const readyPodCount = summary.pod_total ?? (selectedPodCount || observedPodCount)
  const chartTimeDomain: [number, number] = timeChoice === 'live'
    ? [liveNow - (meta.live_window_seconds ?? defaultLiveWindowSeconds), liveNow]
    : [currentResponse?.start ?? 0, currentResponse?.end ?? 0]
  const chartScaleKey = `${timeChoice}:${scope}:${component}:${currentResponse?.start ?? 0}`
  const targetChoice = scope === 'stack' ? 'stack' : component
  const orderedComponents = meta.components.includes('vta')
    ? ['vta', ...meta.components.filter(item => item !== 'vta')]
    : meta.components

  return (
    <div className="metrics-root flex flex-col gap-5">
      <div data-metrics-toolbar className="flex flex-wrap items-center justify-between gap-4">
        <h2>Agent metrics</h2>
        <div className="ml-auto flex max-w-full items-center gap-2 overflow-x-auto">
          <ToggleGroup type="single" spacing={2} value={timeChoice} onValueChange={value => {
            if (!value) return
            const nextTimeChoice = value as TimeChoice
            const next = new URLSearchParams(searchParams)
            if (nextTimeChoice === '1h') next.delete(metricsRangeParam)
            else next.set(metricsRangeParam, nextTimeChoice)
            setLoading(true)
            setResponse(null)
            setError('')
            setSearchParams(next)
          }} aria-label="Metrics time range">
            {availableRanges.map(item => <ToggleGroupItem key={item.value} value={item.value}>{item.label}</ToggleGroupItem>)}
          </ToggleGroup>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Refresh metrics"
            disabled={metricsLoading}
            onClick={() => {
              setLoading(true)
              setError('')
              setRefreshKey(value => value + 1)
            }}
          >
            <RefreshCw data-icon />
          </Button>
        </div>
      </div>
      {meta.mode === 'full_stack' && (
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={2}
          value={targetChoice}
          onValueChange={value => {
            if (!value) return
            setLoading(true)
            setResponse(null)
            setError('')
            if (value === 'stack') setScope('stack')
            else { setScope('component'); setComponent(value) }
          }}
          aria-label="Metrics target"
          className="max-w-full flex-wrap justify-start"
        >
          {orderedComponents.map(item => <ToggleGroupItem key={item} value={item}>{componentLabels[item] ?? item}</ToggleGroupItem>)}
        </ToggleGroup>
      )}
      {error && <Alert variant="destructive"><AlertTriangle /><AlertTitle>Metrics unavailable</AlertTitle><AlertDescription>{displayMetricsError(error)}</AlertDescription></Alert>}
      {!!currentResponse?.warnings?.length && <Alert><AlertTriangle /><AlertTitle>Partial metrics</AlertTitle><AlertDescription>{partialMetricsMessage}</AlertDescription></Alert>}

      {metricsLoading && !currentResponse ? <MetricsSkeleton /> : !currentResponse ? null : !currentResponse.series.length ? (
        <Empty className="min-h-64 border"><EmptyHeader><EmptyMedia variant="icon"><Activity /></EmptyMedia><EmptyTitle>No metrics yet</EmptyTitle><EmptyDescription>The selected workload may still be starting, or Prometheus has not scraped its first sample.</EmptyDescription></EmptyHeader></Empty>
      ) : (
        <>
          <div data-metrics-grid="summary" className="grid sm:grid-cols-2 lg:grid-cols-5">
            <Card data-metrics-card="summary"><CardHeader><CardDescription>CPU now</CardDescription></CardHeader><CardContent><p>{formatCores(summary.cpu_usage_cores ?? 0)}</p>{cpuLimit > 0 && <span className="mt-1 block text-xs text-muted-foreground">of {formatCores(cpuLimit)} limit</span>}</CardContent></Card>
            <Card data-metrics-card="summary"><CardHeader><CardDescription>Memory now</CardDescription></CardHeader><CardContent><p>{formatBytes(summary.memory_working_set_bytes ?? 0)}</p>{memoryLimit > 0 && <span className="mt-1 block text-xs text-muted-foreground">of {formatBytes(memoryLimit)} limit</span>}</CardContent></Card>
            <Card data-metrics-card="summary">
              <CardHeader>
                <CardDescription className="flex items-center gap-1">
                  Storage used
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button variant="ghost" size="icon-xs" aria-label="About storage usage"><CircleHelp data-icon /></Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                      <DialogHeader>
                        <DialogTitle>Storage breakdown</DialogTitle>
                        <DialogDescription>Usable capacity is the space your files use plus the space left to write.</DialogDescription>
                      </DialogHeader>
                      <dl className="grid gap-2 text-sm">
                        {[
                          { label: 'Requested volume size', value: requested },
                          { label: 'Usable capacity', value: usableCapacity },
                          { label: 'Used by files', value: used },
                          { label: 'Available for new writes', value: available },
                        ].map(({ label, value }) => (
                          <div key={label} className="flex justify-between gap-3">
                            <dt>{label}</dt><dd className="shrink-0 font-medium tabular-nums">{formatBytes(value)}</dd>
                          </div>
                        ))}
                      </dl>
                      {(!Number.isFinite(requested) || !Number.isFinite(usableCapacity)) && (
                        <p className="text-sm text-muted-foreground">A dash means no reading is available.</p>
                      )}
                      <section className="grid gap-1 text-sm">
                        <h3 className="font-medium">Why is usable capacity smaller?</h3>
                        <p>The filesystem needs space to track files and recover after a crash. It also keeps some space in reserve. After a resize request, the extra space may take time to appear.</p>
                        {requested === 200 * 1024 ** 2 && target.component === 'vta' && (
                          <details className="text-muted-foreground">
                            <summary className="cursor-pointer">Example from a 200 MiB VTA volume</summary>
                            <p className="mt-1">On this volume, ext4 used 16 MiB for its recovery journal, 12.5 MiB for file indexes and 0.22 MiB for other metadata. It kept another 4 MiB in reserve.</p>
                          </details>
                        )}
                      </section>
                      <section className="grid gap-1 text-sm">
                        <h3 className="font-medium">Database journal</h3>
                        <p>“Used by files” includes the space the journal currently uses.</p>
                        {journalThreshold && <p>The default threshold is <strong>{journalThreshold}</strong>. When the journal reaches it, the database saves pending changes to data files so it can free old entries.</p>}
                        <p>Large imports need room for both the journal and the data files.</p>
                      </section>
                    </DialogContent>
                  </Dialog>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p>{formatBytes(used)}</p>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {Number.isFinite(available) ? `${formatBytes(available)} available` : 'Available space not reported'}
                </span>
              </CardContent>
            </Card>
            <Card data-metrics-card="summary"><CardHeader><CardDescription>Ready pods</CardDescription></CardHeader><CardContent><p>{Math.round(ready)} / {readyPodCount}</p></CardContent></Card>
            <Card data-metrics-card="summary"><CardHeader><CardDescription>Container restarts</CardDescription></CardHeader><CardContent><p>{Math.round(restarts)}</p></CardContent></Card>
          </div>
          <div data-metrics-grid="charts" className="grid">
            <MetricChart key={`cpu:${chartScaleKey}`} title="CPU" icon={Gauge} series={currentResponse.series} metrics={['cpu_usage_cores', 'cpu_limit_cores']} valueFormatter={formatCores} axisValueFormatter={formatAxisCores} timeDomain={chartTimeDomain} timeRange={timeChoice} />
            <MetricChart key={`memory:${chartScaleKey}`} title="Memory" icon={MemoryStick} series={currentResponse.series} metrics={['memory_working_set_bytes', 'memory_limit_bytes']} valueFormatter={formatBytes} axisValueFormatter={formatAxisBytes} timeDomain={chartTimeDomain} timeRange={timeChoice} />
            <MetricChart key={`network:${chartScaleKey}`} title="Network" icon={Network} series={currentResponse.series} metrics={['network_receive_bytes_per_second', 'network_transmit_bytes_per_second']} valueFormatter={value => `${formatBytes(value)}/s`} axisValueFormatter={value => `${formatAxisBytes(value)}/s`} timeDomain={chartTimeDomain} timeRange={timeChoice} />
          </div>
        </>
      )}
    </div>
  )
}
