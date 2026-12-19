import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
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
  url?: string
  onUpdate: (access: PublicRESTAccess) => void
  onRefresh: () => void
}

export function PublicRESTCard({ sessionId, access, url, onUpdate, onRefresh }: Props) {
  const { state: maintenance } = useMaintenance()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now)
  const { state } = access
  const busy = state === 'enabling' || state === 'disabling'
  const failed = state === 'enable_failed' || state === 'disable_failed'
  const enableAfter = access.enable_after ? Date.parse(access.enable_after) : 0
  const coolingDown = enableAfter > now

  useEffect(() => {
    if (!enableAfter) return
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, enableAfter - Date.now()) + 100)
    return () => clearTimeout(timer)
  }, [enableAfter])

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
    const label = retry ? (enable ? 'Retry enabling' : 'Retry disabling') : `${verb} public REST access`
    const disabled = saving || !!maintenance?.enabled || (enable && coolingDown)
    return (
      <Dialog>
        <DialogTrigger asChild>
          <Button variant={enable ? 'default' : 'outline'} size="sm" disabled={disabled}>
            {label}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{verb} public REST access for {sessionId}?</DialogTitle>
            <DialogDescription>
              {enable
                ? 'The Farm will publish a public HTTPS endpoint in the DID document. The URL will remain in its signed history even after you disable access.'
                : 'REST-only clients will lose access. Check that your wallet can use TSP or DIDComm first. You can enable access again after ten minutes.'}
              {' '}Your VTA will restart briefly. DNS and wallet caches may take several minutes to update.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <DialogClose asChild><Button disabled={disabled} onClick={() => void change(enable)}>{verb} access</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <div className="p-card">
      <div className="card-header">
        <div className="p-row between center wrap-flex gap-8">
          <h3 className="card-title">Public REST Access</h3>
          <span role="status" className={`p-badge ${failed ? 'badge-destructive' : busy ? 'badge-warning' : state === 'enabled' ? 'badge-success' : 'badge-secondary'}`}>{labels[state]}</span>
        </div>
      </div>
      <div className="card-content p-col gap-12 text-sm" style={{ paddingTop: 14 }}>
        <p className="p-muted">Allow external clients to reach this VTA over HTTPS. TSP and DIDComm use the mediator in either mode.</p>
        {url && state === 'enabled' && <code className="p-mono break-all">{url}</code>}
        {busy && <p>Restarting the VTA and checking connectivity. You can leave this page while the Farm verifies the change.</p>}
        {failed && <p role="alert" className="text-destructive">The Farm could not confirm the change. The endpoint may still be public. Retry or contact your administrator.</p>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {coolingDown && <p>Enable access again at {new Date(enableAfter).toLocaleTimeString()} after DNS caches have had time to update.</p>}
        {maintenance?.enabled && <p>Changes are unavailable during maintenance.</p>}
        {!busy && <div className="p-row center wrap-flex gap-8">
          {action(state === 'disabled' || state === 'enable_failed')}
          {state === 'enable_failed' && action(false)}
        </div>}
      </div>
    </div>
  )
}
