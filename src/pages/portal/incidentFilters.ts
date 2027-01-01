import type { IncidentListOptions } from '@/lib/api'

export type IncidentFilters = Pick<IncidentListOptions, 'range' | 'status' | 'unread' | 'page'>

export function incidentFilters(params: URLSearchParams): IncidentFilters {
  const range = params.get('range')
  const status = params.get('status')
  const page = Number(params.get('page'))
  return {
    range: range === '24h' || range === '7d' || range === '30d' ? range : 'all',
    status: status === 'firing' || status === 'resolved' ? status : undefined,
    unread: params.get('unread') === 'true',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
  }
}

export function clearIncidentFilters(params: URLSearchParams) {
  for (const key of ['range', 'status', 'unread', 'page']) params.delete(key)
}

export function withIncidentFilters(params: URLSearchParams, changes: Partial<IncidentFilters>) {
  const next = new URLSearchParams(params)
  const { range, status, unread, page } = { ...incidentFilters(params), page: 1, ...changes }
  clearIncidentFilters(next)
  if (range !== 'all') next.set('range', range)
  if (status) next.set('status', status)
  if (unread) next.set('unread', 'true')
  if (page > 1) next.set('page', String(page))
  return next
}
