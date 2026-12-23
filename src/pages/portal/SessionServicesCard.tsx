import { useState } from 'react'
import { SessionActionDialog } from './SessionActionDialog'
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
      <div className="card-content p-col gap-12" style={{ paddingTop: 14 }}>
        {components.map(component => {
          const label = componentLabels[component]
          return (
            <div key={component} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm">{label}</span>
                <SessionActionDialog
                  label={busy === component ? 'Restarting…' : 'Restart'}
                  ariaLabel={`${busy === component ? 'Restarting' : 'Restart'} ${label}`}
                  title={`Restart ${label}?`}
                  confirmLabel={`Restart ${label}`}
                  disabled={disabled}
                  onConfirm={() => void restart(component)}
                >
                  {component === 'mediator' ? 'Message forwarding will pause briefly while the Mediator restarts.'
                    : `${label} will be briefly unavailable while it restarts.`}
                </SessionActionDialog>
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
