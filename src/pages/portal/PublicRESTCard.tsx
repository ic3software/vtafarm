import { useEffect, useState } from 'react'
import { SessionActionDialog } from './SessionActionDialog'
import { useMaintenance } from '@/contexts/maintenance'
import { api, type PublicRESTAccess } from '@/lib/api'

const labels = {
  disabled: 'Disabled',
  enabled: 'Enabled',
  enabling: 'Enabling…',
  disabling: 'Disabling…',
  enable_failed: 'Enable failed',
  disable_failed: 'Disable failed',
}

interface Props {
  sessionId: string
  access: PublicRESTAccess
  canEnable: boolean
  url?: string
  onUpdate: (access: PublicRESTAccess) => void
  onRefresh: () => void
}

export function PublicRESTCard({ sessionId, access, canEnable, url, onUpdate, onRefresh }: Props) {
  const { state: maintenance } = useMaintenance()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now)
  const { state } = access
  const busy = state === 'enabling' || state === 'disabling'
  const failed = state === 'enable_failed' || state === 'disable_failed'
  const enableAfter = canEnable && access.enable_after ? Date.parse(access.enable_after) : 0
  const coolingDown = enableAfter > now

  useEffect(() => {
    if (!enableAfter) return
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, enableAfter - Date.now()) + 100)
    return () => clearTimeout(timer)
  }, [enableAfter])

  if (!canEnable && state === 'disabled') return null

  async function change(enabled: boolean) {
    setSaving(true)
    setError('')
    try {
      onUpdate(await api.setPublicREST(sessionId, enabled))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm the change.')
      onRefresh()
    } finally {
      setSaving(false)
    }
  }

  function action(enable: boolean) {
    const verb = enable ? 'Enable' : 'Disable'
    const retry = enable ? state === 'enable_failed' : state === 'disable_failed'
    const label = retry ? (enable ? 'Retry enabling' : 'Retry disabling') : verb
    const disabled = saving || !!maintenance?.enabled || (enable && coolingDown)
    return (
      <SessionActionDialog
        label={label}
        ariaLabel={`${label} public REST access`}
        title={`${verb} public REST access?`}
        confirmLabel={`${verb} access`}
        disabled={disabled}
        onConfirm={() => void change(enable)}
      >
        {canEnable ? (
          <>
            <span className="p-mono break-all">{sessionId}</span> will restart briefly.{' '}
            {enable
              ? 'The public URL stays in the DID history even after you disable access.'
              : 'REST-only clients will lose access. You can re-enable it in 10 minutes.'}
          </>
        ) : 'You will lose access if you disable it.'}
      </SessionActionDialog>
    )
  }

  return (
    <div className="p-card">
      <div className="card-header">
        <div className="p-row between center wrap-flex gap-8">
          <h3 className="card-title">Public REST Access</h3>
          <span role="status" className={`p-badge ${failed ? 'badge-destructive' : busy ? 'badge-warning' : state === 'enabled' ? 'badge-success' : 'badge-secondary'}`}>{labels[state]}</span>
        </div>
        <p className="card-desc">Allow external clients to reach this VTA over HTTPS. TSP and DIDComm use the mediator in either mode.</p>
      </div>
      <div className="card-content p-col gap-12" style={{ paddingTop: 14 }}>
        {url && state === 'enabled' && <code className="p-mono break-all text-sm">{url}</code>}
        {!busy && <div className="p-row gap-8 wrap-flex">
          {canEnable && (state === 'disabled' || state === 'enable_failed') && action(true)}
          {state !== 'disabled' && action(false)}
        </div>}
        {busy && <p className="text-sm">Checking connectivity. DNS and wallet caches may take a few minutes to update.</p>}
        {failed && <p role="alert" className="text-sm text-destructive">The Farm could not confirm the change. The endpoint may still be public. Retry or contact your administrator.</p>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {coolingDown && <p className="text-sm">Enable access again at {new Date(enableAfter).toLocaleTimeString()} after DNS caches have had time to update.</p>}
        {maintenance?.enabled && <p className="text-sm">Changes are unavailable during maintenance.</p>}
      </div>
    </div>
  )
}
