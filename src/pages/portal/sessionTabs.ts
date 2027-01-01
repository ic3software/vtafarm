import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '@/lib/api'
import { clearIncidentFilters } from './incidentFilters'

function removeInactiveTabParams(params: URLSearchParams, tab: string | null) {
  if (tab !== 'metrics') params.delete('metrics_range')
  if (tab !== 'incidents') clearIncidentFilters(params)
}

export function useSessionTabParams() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')

  useEffect(() => {
    const next = new URLSearchParams(searchParams)
    removeInactiveTabParams(next, requestedTab)
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true })
    }
  }, [requestedTab, searchParams, setSearchParams])

  function selectTab(tab: string, defaultTab = 'overview') {
    const next = new URLSearchParams(searchParams)
    if (tab === defaultTab) next.delete('tab')
    else next.set('tab', tab)
    removeInactiveTabParams(next, tab)
    setSearchParams(next, { replace: true })
  }

  return { requestedTab, selectTab }
}

export function useUnreadIncidents(sessionId: string, running: boolean, admin: boolean) {
  const [unreadCount, setUnreadCount] = useState(0)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!running) return
    let active = true
    const loadUnreadCount = () => {
      api.sessionIncidents(sessionId, {
        range: 'all',
        unread: true,
        page: 1,
        limit: 1,
      }, admin).then(result => {
        if (active) setUnreadCount(result.total ?? result.incidents.length)
      }).catch(() => {})
    }
    loadUnreadCount()
    const interval = setInterval(loadUnreadCount, 30_000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [admin, sessionId, running, revision])

  function refreshUnreadCount(count = 0) {
    if (count > 0) setUnreadCount(current => Math.max(0, current - count))
    // Discard any in-flight poll and reconcile reads from other tabs or administrators.
    setRevision(current => current + 1)
  }

  return { unreadCount, refreshUnreadCount }
}
