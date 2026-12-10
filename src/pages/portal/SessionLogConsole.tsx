import { useEffect, useRef, useState } from 'react'
import { API_BASE, type SetupStatus, type UpgradeComponent } from '@/lib/api'

interface Props {
  sessionId: string
  status: SetupStatus
  admin?: boolean
  registryPhase?: string
  registryDid?: string
  source?: UpgradeComponent
}

export function SessionLogConsole({ sessionId, status, admin, registryPhase, registryDid, source }: Props) {
  const [logs, setLogs] = useState<string[]>([])
  const [error, setError] = useState('')
  const consoleBodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (['setup_pending', 'dns_provisioned', 'awaiting_did_publication', 'vta_setup_complete', 'dns_provision', 'awaiting_admin_did'].includes(status)) return
    const base = admin ? '/api/v1/admin/setup-sessions' : '/api/v1/setup'
    const query = source ? `?source=${source}` : ''
    const stream = new EventSource(`${API_BASE}${base}/${encodeURIComponent(sessionId)}/logs${query}`, { withCredentials: true })
    stream.onopen = () => setError('')
    stream.onmessage = event => setLogs(previous => [...previous, event.data])
    stream.addEventListener('done', () => stream.close())
    stream.onerror = event => {
      setError(event instanceof MessageEvent ? event.data : 'Log stream disconnected.')
      stream.close()
    }
    return () => stream.close()
  }, [admin, sessionId, status, registryPhase, registryDid, source])

  useEffect(() => {
    const el = consoleBodyRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [logs])

  return (
    <div className="p-console">
      <div className="console-head">
        <div className="dots"><span/><span/><span/></div>
        <span className="p-mono">vtafarm · {source ?? 'provision'} --follow {sessionId}</span>
        <span className="grow"/>
        {!error && logs.length > 0 && status !== 'running' && status !== 'failed' && (
          <span className="p-badge badge-warning" style={{ height: 18, fontSize: 10, background: 'color-mix(in srgb, var(--warning) 16%, transparent)' }}>
            <span className="dot pulse-dot"/>streaming
          </span>
        )}
      </div>
      <div className="console-body" style={{ minHeight: 120 }} ref={consoleBodyRef}>
        {logs.length === 0 && !error ? (
          <div className="ln"><span className="p-muted text-xs">
            {status === 'awaiting_admin_did' || status === 'vta_setup_complete' ? 'Waiting for admin DID provisioning…' : 'No logs yet.'}
          </span></div>
        ) : logs.map((line, i) => (
          <div key={i} className="ln"><span className="msg">{line}</span></div>
        ))}
        {error && <p role="alert" className="text-xs">{error}</p>}
      </div>
    </div>
  )
}
