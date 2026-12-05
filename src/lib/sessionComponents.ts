import { ALL_COMPONENTS, type SetupMode, type UpgradeComponent } from './api'

export const componentLabels: Record<UpgradeComponent, string> = {
  vta: 'VTA',
  mediator: 'Mediator',
  dids: 'DID Hosting',
  vtc: 'VTC',
  'trust-registry': 'Trust Registry',
}

/** Components a session of this mode runs — mirrors the backend's UpgradeComponentModes. */
export function sessionComponents(mode: SetupMode, registryActive: boolean): UpgradeComponent[] {
  if (mode !== 'full_stack') return ['vta']
  return ALL_COMPONENTS.filter(component => component !== 'trust-registry' || registryActive)
}
