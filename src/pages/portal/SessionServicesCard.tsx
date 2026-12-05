import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { useMaintenance } from '@/contexts/maintenance'
import { api, type SetupSession, type UpgradeComponent } from '@/lib/api'
import { componentLabels, sessionComponents } from '@/lib/sessionComponents'

interface Props {
  session: SetupSession
  admin?: boolean
  onRestarted: (component: UpgradeComponent) => void
}

export function SessionServicesCard({ session, admin = false, onRestarted }: Props) {
  const { state: maintenance } = useMaintenance()
  const [busy, setBusy] = useState<UpgradeComponent | null>(null)
  const [failure, setFailure] = useState<{ component: UpgradeComponent; message: string } | null>(null)
  const components = sessionComponents(session.mode, session.trust_registry?.state === 'active')
  const maintenanceBlocked = !admin && maintenance?.enabled
  const disabled = !!maintenanceBlocked || busy !== null

  async function restart(component: UpgradeComponent) {
    if (disabled) return
    setBusy(component)
    setFailure(null)
    try {
      await api.restartSessionService(session.id, component, admin)
      onRestarted(component)
    } catch (err) {
      setFailure({ component, message: err instanceof Error && err.message ? err.message : 'Could not confirm service readiness.' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="p-card">
      <div className="card-header">
        <h3 className="card-title">Restart Services</h3>
      </div>
      <div className="card-content p-col gap-12 text-sm" style={{ paddingTop: 14 }}>
        {components.map(component => {
          const label = componentLabels[component]
          return (
            <div key={component} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <span>{label}</span>
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm" aria-label={`${busy === component ? 'Restarting' : 'Restart'} ${label}`} disabled={disabled}>
                      {busy === component ? 'Restarting…' : 'Restart'}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Restart {label}?</DialogTitle>
                      <DialogDescription>
                        {component === 'mediator' ? 'Message forwarding will pause briefly while the Mediator restarts.'
                          : `${label} will be briefly unavailable while it restarts.`}
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                      <DialogClose asChild>
                        <Button disabled={disabled} onClick={() => void restart(component)}>Restart {label}</Button>
                      </DialogClose>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
              {failure?.component === component && (
                <span role="alert" className="text-sm text-destructive">{failure.message}</span>
              )}
            </div>
          )
        })}
        {maintenanceBlocked && <p className="text-sm text-muted-foreground">Restarts are unavailable during maintenance.</p>}
      </div>
    </div>
  )
}
