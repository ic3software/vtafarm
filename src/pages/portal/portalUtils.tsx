import { useState, useEffect } from 'react'
import { api, type DomainInfo, type DomainType, type SetupMode, type SetupSession, type SetupStatus } from '@/lib/api'

const STATUS_META: Record<SetupStatus, { cls: string; label: string }> = {
  // vta_only
  setup_pending:      { cls: 'badge-secondary',   label: 'setup queued' },
  dns_provisioned:    { cls: 'badge-secondary',   label: 'DNS provisioned' },
  vta_setup_running:  { cls: 'badge-warning',     label: 'setup running' },
  awaiting_did_publication: { cls: 'badge-warning', label: 'publish DID log' },
  vta_setup_complete: { cls: 'badge-warning',     label: 'setup complete' },
  provisioning:       { cls: 'badge-warning',     label: 'provisioning' },
  running:            { cls: 'badge-success',     label: 'running' },
  // pooled vta_only inventory
  pool_creating:      { cls: 'badge-secondary',   label: 'queued' },
  pool_publishing:    { cls: 'badge-warning',     label: 'publishing DID' },
  pool_prepared:      { cls: 'badge-warning',     label: 'finalizing prebuild' },
  pool_waiting:       { cls: 'badge-success',     label: 'prebuilt and waiting' },
  deleting:           { cls: 'badge-warning',     label: 'deleting' },
  // full_stack
  dns_provision:         { cls: 'badge-secondary', label: 'DNS provisioning' },
  // Every session confirms its hostnames resolve before any cluster resources
  // are spent on them; only a custom domain waits for a certificate.
  dns_wait:               { cls: 'badge-warning',   label: 'verifying DNS' },
  env_provision:          { cls: 'badge-warning',   label: 'env provisioning' },
  k8s_provision:          { cls: 'badge-warning',   label: 'k8s provisioning' },
  tls_provision:          { cls: 'badge-warning',   label: 'issuing certificate' },
  step_vta_setup:         { cls: 'badge-warning',   label: 'Agent setup' },
  step_mediator_p1:       { cls: 'badge-warning',   label: 'mediator setup (1/3)' },
  step_mediator_reprov:   { cls: 'badge-warning',   label: 'mediator setup (2/3)' },
  step_mediator_p2:       { cls: 'badge-warning',   label: 'mediator setup (3/3)' },
  step_dids_p1:           { cls: 'badge-warning',   label: 'DID hosting setup (1/4)' },
  step_dids_provision:    { cls: 'badge-warning',   label: 'DID hosting setup (2/4)' },
  step_dids_p2:           { cls: 'badge-warning',   label: 'DID hosting setup (3/4)' },
  step_dids_invite:       { cls: 'badge-warning',   label: 'DID hosting setup (4/4)' },
  step_dids_load_did:     { cls: 'badge-warning',   label: 'loading DID logs' },
  step_dids_grant_farm:   { cls: 'badge-warning',   label: 'granting farm access' },
  deploy_dids:            { cls: 'badge-warning',   label: 'deploying DID host' },
  deploy_mediator:        { cls: 'badge-warning',   label: 'deploying mediator' },
  step_vta_register_dids: { cls: 'badge-warning',   label: 'registering DID host with VTA' },
  awaiting_admin_did:     { cls: 'badge-warning',   label: 'awaiting admin DID' },
  step_import_admin_did:  { cls: 'badge-warning',   label: 'importing admin DID' },
  deploy_vta:             { cls: 'badge-warning',   label: 'deploying VTA' },
  step_vtc_setup_key:     { cls: 'badge-warning',   label: 'VTC setup (1/2)' },
  step_vtc_acl_grant:     { cls: 'badge-warning',   label: 'VTC setup (2/2)' },
  step_vtc_setup:         { cls: 'badge-warning',   label: 'VTC community setup' },
  deploy_vtc:             { cls: 'badge-warning',   label: 'deploying VTC' },
  step_trust_registry: { cls: 'badge-warning', label: 'setting up Trust Registry' },
  // shared
  failed: { cls: 'badge-destructive', label: 'failed' },
}

const NON_PULSING = new Set<SetupStatus>(['setup_pending', 'dns_provisioned', 'dns_provision', 'awaiting_did_publication'])

export function statusBadge(status: SetupSession['status']) {
  const { cls, label } = STATUS_META[status] ?? { cls: 'badge-secondary', label: status }
  const done = status === 'running'
  const failed = status === 'failed'
  const pulse = !done && !failed && !NON_PULSING.has(status)
  return (
    <span className={`p-badge ${cls}`}>
      {pulse
        ? <span className="dot pulse-dot" />
        : done
          ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}><path d="M20 6 9 17l-5-5"/></svg>
          : failed
            ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}><path d="M18 6 6 18M6 6l12 12"/></svg>
            : null}
      {label}
    </span>
  )
}

/**
 * What a session's mode is called in the portal. The raw `vta_only` /
 * `full_stack` values are database identifiers and mean nothing to the person
 * who owns the agent; the admin panel keeps its own operator-facing labels.
 */
export function modeLabel(mode: SetupMode): string {
  return mode === 'vta_only' ? 'Trust Agent' : 'VTC'
}

export function initials(uniqueId: string) {
  return uniqueId.slice(0, 2).toUpperCase() || '??'
}

// Where a session's hostnames come from. `managed` is the default and the
// common case, so it stays quiet; the other two are worth noticing.
const DOMAIN_TYPE_META: Record<DomainType, { cls: string; label: string }> = {
  managed: { cls: 'badge-secondary', label: 'managed' },
  custom: { cls: 'badge-default', label: 'custom' },
  platform: { cls: 'badge-warning', label: 'platform' },
}

export function domainTypeBadge(type: DomainType | undefined) {
  const meta = DOMAIN_TYPE_META[type ?? 'managed'] ?? DOMAIN_TYPE_META.managed
  return <span className={`p-badge ${meta.cls}`}>{meta.label}</span>
}

export function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} hr ago`
  return `${Math.floor(h / 24)} days ago`
}

// ── Phase grouping (coarse UI phases over the raw backend status machine) ────

export interface Phase {
  key: string
  label: string
  statuses: SetupStatus[]
}

export const VTA_ONLY_PHASES: Phase[] = [
  { key: 'create', label: 'Create session', statuses: [] },
  { key: 'environment', label: 'Prepare environment', statuses: ['setup_pending', 'dns_provisioned'] },
  { key: 'vta_setup', label: 'Agent setup', statuses: ['vta_setup_running'] },
  { key: 'admin_did', label: 'Admin DID', statuses: ['vta_setup_complete'] },
  { key: 'deploy_vta', label: 'Deploy agent', statuses: ['provisioning', 'deploy_vta'] },
  { key: 'running', label: 'Running', statuses: ['running'] },
]

export const VTA_ONLY_EXTERNAL_PHASES: Phase[] = [
  ...VTA_ONLY_PHASES.slice(0, 3),
  { key: 'publish_did', label: 'Publish DID', statuses: ['awaiting_did_publication'] },
  ...VTA_ONLY_PHASES.slice(3),
]

export function vtaOnlyPhases(external: boolean): Phase[] {
  return external ? VTA_ONLY_EXTERNAL_PHASES : VTA_ONLY_PHASES
}

// The full_stack pipeline. The two offline VTC prep steps (setup key + ACL
// grant) run right after the admin DID is imported, so they fold into that
// phase; the live community setup and its deploy get their own phase after
// the VTA is up.
export const FULL_STACK_PHASES: Phase[] = [
  { key: 'create',    label: 'Create session',    statuses: [] },
  // dns_wait and tls_provision fold in here rather than adding steps: they are
  // both pre-flight for the same phase, and the stepper keeps one shape for
  // every mode and domain kind.
  { key: 'dns_env',   label: 'DNS & environment', statuses: ['dns_provision', 'dns_wait', 'env_provision', 'k8s_provision', 'tls_provision'] },
  { key: 'vta_setup', label: 'Agent setup',         statuses: ['step_vta_setup'] },
  { key: 'mediator',  label: 'Mediator setup',    statuses: ['step_mediator_p1', 'step_mediator_reprov', 'step_mediator_p2'] },
  { key: 'dids',      label: 'DID hosting setup', statuses: ['step_dids_p1', 'step_dids_provision', 'step_dids_p2', 'step_dids_invite', 'step_dids_load_did', 'step_dids_grant_farm'] },
  { key: 'going_live', label: 'Deploy D+M',       statuses: ['deploy_dids', 'deploy_mediator', 'step_vta_register_dids'] },
  { key: 'admin_did', label: 'Admin DID',         statuses: ['awaiting_admin_did', 'step_import_admin_did', 'step_vtc_setup_key', 'step_vtc_acl_grant'] },
  { key: 'deploy_vta', label: 'Deploy agent',       statuses: ['deploy_vta'] },
  { key: 'vtc',       label: 'VTC setup',         statuses: ['step_vtc_setup', 'deploy_vtc'] },
  { key: 'running',   label: 'Running',           statuses: ['running'] },
]

const TRUST_REGISTRY_PHASE: Phase = {
  key: 'trust_registry', label: 'Trust Registry', statuses: ['step_trust_registry'],
}

export function fullStackPhases(registryEnabled: boolean): Phase[] {
  if (!registryEnabled) return FULL_STACK_PHASES
  return [...FULL_STACK_PHASES.slice(0, -1), TRUST_REGISTRY_PHASE, FULL_STACK_PHASES.at(-1)!]
}


export function phaseIndex(phases: Phase[], status: SetupStatus | undefined): number {
  if (!status) return 0
  return phases.findIndex(p => p.statuses.includes(status))
}

// ── Copy-to-clipboard helper for the many copyable values in full_stack output ──

export function useCopyState(timeoutMs = 2000) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  function copy(key: string, value: string) {
    navigator.clipboard.writeText(value).catch(() => {})
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(k => (k === key ? null : k)), timeoutMs)
  }
  return { copiedKey, copy }
}

// ── Hostnames ────────────────────────────────────────────────────────────────

export type HostComponent = 'vta' | 'vtc' | 'mediator' | 'dids'

/**
 * The hostname one component of a session gets — the single place the UI is
 * allowed to compose one, mirroring the API's own derivation.
 *
 * `fixedLabels` selects the form custom and platform domains use, where the
 * four labels are the same for every session (`vta.aaa.com`) because the
 * domain already identifies the owner; managed domains carry the user-chosen
 * name in the label (`vta-alice.firstperson.dev`). Note the VTC's name is its
 * own `vtc_name`, not the session's `vta_name`.
 *
 * `env_prefix` is applied for us, so `dev-` appears automatically against a
 * local API.
 */
export function componentHost(
  info: DomainInfo,
  component: HostComponent,
  opts: { fixedLabels: boolean; name?: string; domain?: string },
): string {
  const label = opts.fixedLabels
    ? `${info.env_prefix}${component}`
    : `${info.env_prefix}${component}-${opts.name}`
  return `${label}.${opts.domain ?? info.managed_domain}`
}

// Environment-static, so one fetch serves every view for the lifetime of the
// page. Returns null until it resolves — render the surrounding copy without
// the hostname rather than guessing at one.
//
// Two caches because there are two endpoints: the portal and the admin panel
// authenticate with different cookies, so each has its own route returning the
// identical payload.
const domainInfoCache: Record<'user' | 'admin', Promise<DomainInfo> | null> = { user: null, admin: null }

export function useDomainInfo(variant: 'user' | 'admin' = 'user'): DomainInfo | null {
  const [info, setInfo] = useState<DomainInfo | null>(null)
  useEffect(() => {
    let cancelled = false
    domainInfoCache[variant] ??= variant === 'admin' ? api.adminDomainInfo() : api.domainInfo()
    domainInfoCache[variant]!
      .then(d => { if (!cancelled) setInfo(d) })
      .catch(() => { domainInfoCache[variant] = null })
    return () => { cancelled = true }
  }, [variant])
  return info
}

// ── Shared admin-DID (did:key) validation ────────────────────────────────────

const ADMIN_DID_RE = /^did:key:z[1-9A-HJ-NP-Za-km-z]{20,}$/

export function isValidAdminDid(s: string): boolean {
  return ADMIN_DID_RE.test(s)
}
