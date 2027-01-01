declare global {
  interface Window {
    __VTAFARM_CONFIG__?: {
      apiUrl?: string
    }
  }
}

// Runtime, not build time: Vite would bake one domain into the image.
const _apiUrl = window.__VTAFARM_CONFIG__?.apiUrl || import.meta.env.VITE_API_URL
if (!_apiUrl) {
  throw new Error(
    'No API URL. In development set VITE_API_URL in .env; ' +
      'in a container the vtafarm chart mounts it at /config.js.',
  )
}
export const API_BASE: string = _apiUrl
export const PUBLIC_SIGNUP_CONFIG = {
  discordUrl: 'https://discord.gg/RC7WVr6jDR',
}

export interface MobileConnection {
  request_id: string
  status: 'open' | 'claimed' | 'confirmed' | 'provisioning' | 'released' | 'rejected' | 'lapsed' | 'failed'
  vta_did: string
  operation: 'provision_vta' | 'grant_acl'
  expires_at: string
  confirm_by?: string
  trigger_link?: string
  claim_check?: string
  candidate_did?: string
  error?: string
}

export interface MobileConnectionState {
  enabled: boolean
  server_time: string
  connection: MobileConnection | null
}

export type SetupStatus =
  // vta_only
  | 'setup_pending' | 'dns_provisioned' | 'vta_setup_running' | 'awaiting_did_publication' | 'vta_setup_complete' | 'provisioning' | 'running'
  // pooled vta_only inventory
  | 'pool_creating' | 'pool_publishing' | 'pool_prepared' | 'pool_waiting' | 'deleting'
  // full_stack
  | 'dns_provision' | 'dns_wait' | 'env_provision' | 'k8s_provision' | 'tls_provision'
  | 'step_vta_setup'
  | 'step_mediator_p1' | 'step_mediator_reprov' | 'step_mediator_p2'
  | 'step_dids_p1' | 'step_dids_provision' | 'step_dids_p2' | 'step_dids_invite'
  | 'step_dids_load_did' | 'step_dids_grant_farm' | 'deploy_dids' | 'deploy_mediator'
  | 'step_vta_register_dids' | 'awaiting_admin_did' | 'step_import_admin_did'
  | 'step_vtc_setup_key' | 'step_vtc_acl_grant' | 'deploy_vta'
  | 'step_vtc_setup' | 'deploy_vtc' | 'step_trust_registry'
  // shared
  | 'failed'

export type SetupMode = 'vta_only' | 'full_stack'

/**
 * Where a session's hostnames come from — orthogonal to its mode.
 *
 * `managed` derives the labels from the user's chosen name in our own zone
 * (`vta-alice.firstperson.dev`); `custom` and `platform` both use the four
 * fixed labels (`vta.`, `vtc.`, `mediator.`, `dids.`) and differ only in who
 * owns the zone — theirs vs. ours.
 */
export type DomainType = 'managed' | 'custom' | 'platform'

/**
 * The kind of a `domains` row. Narrower than `DomainType`: a managed session
 * has no domain row at all, so `managed` is not a kind anything can carry.
 */
export type DomainKind = 'custom' | 'platform'

export interface SetupSessionUrls {
  vta: string
  mediator: string
  dids: string
  vtc: string
}

export interface SetupSessionCollected {
  vta_did?: string
  mediator_did?: string
  did_hosting_did?: string
  mediator_admin_did?: string
  did_hosting_admin_did?: string
  vtc_did?: string
}

export interface SetupSessionActionRequired {
  dids_admin_enroll_url?: string
  dids_admin_enroll_claim_code?: string
  reveal_keys_once?: boolean
  install_url?: string
  claim_code?: string
}

/** Where a VTA-only agent's DID hosting came from. The mediator is chosen separately. */
export type ConnectionSource = 'platform' | 'in_farm' | 'external'
export type LogSource = 'retained' | 'kubernetes'

export interface ConnectionInspection {
  source: ConnectionSource
  provider?: string
  did_hosting_url: string
  did_hosting_did: string
  mediator_did: string
  manual_publication: boolean
}

export interface TrustRegistryState {
  enabled: boolean
  state: 'disabled' | 'enabling' | 'active' | 'failed'
  phase: string
  image: string
  did: string
  error: string
}

export interface PublicRESTAccess {
  state: 'disabled' | 'enabling' | 'enabled' | 'disabling' | 'enable_failed' | 'disable_failed'
  enable_after?: string
}

export interface SetupSession {
  public_rest?: PublicRESTAccess
  id: string
  status: SetupStatus
  /** Configured source; individual retained-log requests can still fall back to Kubernetes. */
  log_source?: LogSource
  /** Status that was active immediately before status became `failed`. */
  failed_stage?: SetupStatus
  mode: SetupMode
  /** vta_only: where its DID hosting came from. */
  connection_source?: ConnectionSource
  /** vta_only + in_farm: the stack it connected to. */
  provider?: string
  /**
   * vta_only + in_farm: that stack has been deleted. The agent keeps running —
   * nothing of its own was touched — but its DID no longer resolves and its
   * mediator is gone.
   */
  provider_gone?: boolean
  /** managed | custom | platform — where this session's hostnames come from. */
  domain_type?: DomainType
  /** The zone the hostnames sit under (`firstperson.dev`, `aaa.com`). */
  domain?: string
  url?: string
  urls?: SetupSessionUrls
  vta_name?: string
  vta_image?: string
  mediator_image?: string
  dids_image?: string
  vtc_image?: string
  trust_registry_image?: string
  trust_registry?: TrustRegistryState
  vta_did?: string
  mediator_did?: string
  did_hosting_did?: string
  did_log_url?: string
  collected?: SetupSessionCollected
  action_required?: SetupSessionActionRequired
  dids_enroll_used?: boolean
  vtc_install_used?: boolean
  mediator_admin_key?: string
  webvh_admin_key?: string
  error_msg?: string
  created_at: string
  updated_at?: string
}

export type MetricsScope = 'stack' | 'component' | 'pod'
export type MetricsRange = '1h' | '6h' | '24h' | '7d' | '30d'
export type LogRange = '1d' | '7d' | '30d'

export interface MetricsTarget {
  scope: MetricsScope
  component?: string
  pod?: string
}

export interface MetricsPod {
  name: string
  component: string
  ready: boolean
  started_at?: string
  last_termination_reason?: string
}

export interface MetricsMeta {
  plan: 'free' | 'premium'
  retention_days: 7 | 30
  live_enabled: boolean
  live_interval_seconds?: number
  live_window_seconds?: number
  mode: SetupMode
  components: string[]
  pods: MetricsPod[]
}

export interface MetricsPoint {
  timestamp: number
  value: number
}

export interface MetricsSeries {
  metric: string
  labels?: Record<string, string>
  points: MetricsPoint[]
}

export interface MetricsResponse {
  target: MetricsTarget
  start: number
  end: number
  step_seconds: number
  series: MetricsSeries[]
  summary: Record<string, number>
  warnings?: string[]
}

export interface MetricsLiveSample {
  observed_at: number
  series: MetricsSeries[]
  warnings?: string[]
}

export type IncidentSeverity = 'warning' | 'critical'
export type IncidentStatus = 'firing' | 'resolved'

export interface Incident {
  id: string
  session_id: string
  cluster: string
  alert_name: string
  type: string
  component: 'vta' | 'mediator' | 'dids' | 'vtc' | 'trust-registry'
  resource?: 'cpu' | 'memory' | 'storage' | string
  severity: IncidentSeverity
  status: IncidentStatus
  title: string
  message: string
  usage_percent?: number
  storage?: { requested_bytes?: number; used_bytes: number; available_bytes: number }
  started_at: string
  resolved_at?: string
  last_seen_at: string
  read_at?: string
  downtime_seconds?: number
  created_at: string
  updated_at: string
}

export interface IncidentList {
  incidents: Incident[]
  page?: number
  page_size?: number
  total?: number
  total_pages?: number
}

export interface IncidentListOptions {
  range: '24h' | '7d' | '30d' | 'all'
  status?: IncidentStatus
  resource?: 'cpu' | 'memory' | 'storage' | 'runtime' | 'availability'
  unread?: boolean
  page: number
  limit: number
}

export type MarkIncidentsReadInput =
  | { incident_ids: string[]; all?: never }
  | { all: true; incident_ids?: never }

/**
 * Why a mode can't be created right now.
 *
 * `at_capacity` is transient. The three `platform_stack_*` /
 * `shared_infra_*` reasons are `vta_only`-only: that mode is just the VTA,
 * wired to the mediator and DID hosting the **platform stack** provides, so it
 * cannot be created before an admin has stood that up and pointed this server
 * at it. `full_stack` runs its own and is never gated on it.
 */
export type UnavailableReason =
  | 'at_capacity'
  | 'platform_stack_missing'
  | 'platform_stack_not_ready'
  | 'shared_infra_unconfigured'

/** Whether one mode can be created, and if not, why. */
export interface ModeAvailability {
  count: number
  /** Includes capacity and the platform-stack prerequisite for VTA Only. */
  available: boolean
  reason?: UnavailableReason
  /** A sentence to show the user. Prefer it over composing copy client-side. */
  detail?: string
  custom_target_allowed?: boolean
}

/**
 * Per-mode createability, used by the create screen to disable the button
 * before submitting.
 *
 * Capacity fails open: when the cluster can't be measured, `determinable` is
 * false and no mode is blocked on capacity, so a transient outage never wrongly
 * stops creation. The platform-stack dependency is not capacity and does not
 * fail open — it's a hard prerequisite, so `available` already accounts for it.
 */
export interface SetupAvailability {
  vta_only: ModeAvailability
  full_stack: ModeAvailability
  metrics_available: boolean
  storage_available: boolean
  determinable: boolean
}

/**
 * Hostname facts for this environment, so the UI never hardcodes the
 * production shape (`vta-<name>.firstperson.dev`), which is wrong against a
 * local API and will be wrong again for custom and platform domains. Route
 * every displayed hostname through `componentHost()` in `portalUtils`.
 */
export interface DomainInfo {
  /** The zone managed sessions are created under (CLUSTER_DOMAIN). */
  managed_domain: string
  /** Prefixed onto every DNS label the API creates — `dev-` locally, `` in production. */
  env_prefix: string
  /** External IP of the cluster ingress; empty when the cluster isn't configured. */
  target_ip: string
  /** Hostname a custom domain's records point at, e.g. `dev-lb.firstperson.dev`. */
  target_host?: string
}

export type HostComponentName = 'vta' | 'mediator' | 'dids' | 'vtc'

/**
 * One hostname the user must point at us, plus its last resolution.
 *
 * `expected_value` is always the CNAME target, never an IP: the user's records
 * are effectively permanent — their DID-hosting hostname is embedded in every
 * `did:webvh` the session mints — so they point at a name we can repoint later
 * without anyone editing their DNS again.
 */
export interface DnsRecordStatus {
  component: HostComponentName
  fqdn: string
  expected_type: 'CNAME'
  expected_value: string
  resolved: string[]
  cname?: string
  ok: boolean
  /**
   * Why it failed, in words meant for the user. **Render this rather than
   * composing DNS advice in the UI** — one source of truth, and it stays
   * correct as the checker improves.
   */
  detail?: string
}

/** The control challenge. Accepted at the `_vtafarm-challenge` name or the apex. */
export interface TxtRecordStatus {
  name: string
  expected: string
  /** Every value found at either name; a match on any one passes. */
  found: string[]
  ok: boolean
  detail?: string
}

export interface Domain {
  id: number
  domain: string
  kind: DomainKind
  verified: boolean
  verified_at: string | null
  /** vta_name of the session running on this domain, when there is one. */
  in_use_by?: string
  /** What all four CNAMEs point at. */
  target: string
  /**
   * Whether this response performed live lookups. False on the list endpoint,
   * which never resolves — show no per-record status at all, not a failure.
   */
  checked: boolean
  /**
   * When a check last resolved this domain, null if never. The server refuses
   * another inside a minute of it (429), so this — not local state — is what
   * the Verify countdown must be derived from: it survives a reload and is the
   * same answer the API is enforcing.
   */
  last_checked_at: string | null
  /** The TXT challenge to create. Present while pending, absent once verified. */
  txt?: TxtRecordStatus
  records: DnsRecordStatus[]
}

export interface UserInfo {
  id: number
  unique_id: string
  role: 'user' | 'admin'
}

export interface WalletLoginBinding {
  id: number
  login_did: string
  created_at: string
}

export interface User {
  id: number
  unique_id: string
  /** Self-declared at signup (unverified); null for pre-email and admin-invited accounts. */
  email: string | null
  fullstack_access: boolean
  /**
   * The account that owns the platform stack. Not a login — no passkey, no
   * email — so nothing meant for a person (Fullstack Access, recovery links) should
   * be offered on it.
   */
  system?: boolean
  created_at: string
  updated_at: string
}

export interface AdminRecord {
  id: number
  unique_id: string
  created_at: string
  updated_at: string
}

export interface PasskeyRecord {
  id: number
  name: string
  created_at: string
  last_used_at: string | null
}

export interface Invitation {
  id: number
  token: string
  admin_id: number
  expires_at: string
  used_at: string | null
  created_at: string
}

export interface AdminSetupSession {
  /** Numeric PK — the sort key, never an address. Routes take `vta_name`. */
  id: number
  user_id: number
  user_unique_id: string
  user_email?: string
  /** The session's name AND its identifier: globally unique, and what the routes take. */
  vta_name: string
  vtc_name?: string
  mode: SetupMode
  /**
   * The `platform` row is the farm's own stack — the one deletion that needs
   * an explicit `confirm` body, since every `vta_only` session loses its
   * mediator and DID host with it.
   */
  domain_type: DomainType
  status: SetupStatus
  /** State-machine stage that failed; deploy stages can be recovered with a replacement image. */
  failed_stage?: SetupStatus
  error_msg?: string
  fqdn: string
  vta_image?: string
  mediator_image?: string
  dids_image?: string
  vtc_image?: string
  trust_registry_enabled?: boolean
  trust_registry_image?: string
  resources: AdminSessionResourceSummary[]
  created_at: string
  /** vta_only: where its DID hosting came from. */
  connection_source?: ConnectionSource
  /** vta_only + in_farm: the stack it connected to. */
  provider?: string
  /** vta_only + in_farm: that stack has been deleted. */
  provider_gone?: boolean
}

export interface AdminSessionResourceSummary {
  component: UpgradeComponent
  cpu_request: string
  cpu_limit: string
  memory_request: string
  memory_limit: string
  customized: boolean
}

export interface ResourceDefaults {
  resources: Record<UpgradeComponent, ResourceDefaultProfile>
  factory_defaults: Record<UpgradeComponent, ResourceDefaultProfile>
}

export interface ResourceProfile {
  cpu_request: string
  cpu_limit: string
  memory_request: string
  memory_limit: string
}

export interface ResourceDefaultProfile extends ResourceProfile {
  storage_size: string
}

export interface WorkloadResource {
  component: UpgradeComponent
  defaults: ResourceProfile
  desired: ResourceProfile
  actual: ResourceProfile
  status: 'in_sync' | 'drifted' | 'failed'
  apply_error?: string
}

type UsageMetric = 'memory_peak_bytes' | 'memory_p95_bytes' | 'cpu_peak_cores' | 'cpu_p95_cores' | 'storage_used_bytes'
export type WorkloadUsage = Partial<Record<UsageMetric, Record<string, Partial<Record<UpgradeComponent, number>>>>>

export interface ComponentVolume {
  requested: string
  capacity: string
  conditions?: { type: string; message?: string; status: string }[]
  options: { label: string; mi: number }[]
}

export interface AdminSessionResources {
  session_id: string
  mode: SetupMode
  resources: WorkloadResource[]
}

export interface ResourceApplyResult {
  session_id: string
  component: UpgradeComponent
  status: 'applied' | 'failed' | 'skipped'
  error?: string
}

export type LoadTestStatus =
  | 'creating' | 'active' | 'partial' | 'failed'
  | 'deleting' | 'deleted' | 'delete_failed'

export interface LoadTestSession {
  id: number
  vta_name: string
  status: SetupStatus
  error_msg?: string
  fqdn: string
}

export interface LoadTestRun {
  id: number
  status: LoadTestStatus
  error_msg?: string
  requested_count: number
  created_count: number
  running_count: number
  failed_count: number
  vta_image: string
  created_at: string
  updated_at: string
  sessions: LoadTestSession[]
}

export interface LoadTestCheck {
  id: number
  checked_at: string
  online_count: number
  total: number
  all_online: boolean
  sessions: Array<{
    vta_name: string
    status: SetupStatus
    online: boolean
    reason?: string
  }>
}

/**
 * The farm's own `full_stack` at `vta.{CLUSTER_DOMAIN}` and friends — the
 * mediator and DID host every `vta_only` session points at.
 *
 * `exists: false` covers both "never created" and "created then torn down":
 * the `domains` row outlives its session, so `domain` may still be set in the
 * second case.
 */
export interface PlatformStack {
  exists: boolean
  /** The session's `vta_name` — present only while one exists. */
  id?: string
  status?: SetupStatus
  log_source?: LogSource
  failed_stage?: SetupStatus
  /** Reaches no hostname; it survives only in `did:webvh` paths. */
  label?: string
  domain?: string
  urls?: SetupSessionUrls
  images?: { vta: string; mediator: string; dids: string; vtc: string; 'trust-registry'?: string }
  trust_registry?: TrustRegistryState
  /**
   * `vta_did` is what an admin feeds to `pnm setup` locally to mint the admin
   * DID the stack parks waiting for — so it has to be on screen before that
   * DID can be asked for.
   */
  collected?: SetupSessionCollected
  /**
   * What every VTA-only agent is wired to at creation, read off this stack
   * directly. `mediator_did` is empty until the pipeline mints it. These were
   * environment values an admin pasted in; nothing is copied any more, so this
   * block is reporting, not instructions.
   */
  provides?: {
    mediator_did: string
    did_hosting_server_url: string
    did_hosting_control_url: string
  }
  /**
   * This server uploads every VTA-only agent's DID log to this daemon under its
   * own keypair (`DID_HOSTING_DID`), so that DID needs an admin ACL entry here.
   * The stack enrolls it offline while provisioning — this reports the result
   * rather than asking for anything, and `granted: false` means no keypair was
   * configured when the stack was built.
   */
  farm_acl?: {
    server_did: string
    client_did: string
    granted: boolean
  }
  /**
   * The same post-provisioning outputs a user's session hands back. Not
   * decoration: without the VTC install URL and its claim code nobody can
   * claim the platform community, and the two admin keys are shown for
   * offline backup and reachable nowhere else.
   */
  action_required?: SetupSessionActionRequired
  dids_enroll_used?: boolean
  vtc_install_used?: boolean
  mediator_admin_key?: string
  webvh_admin_key?: string
  error_msg?: string
  created_at?: string
  updated_at?: string
}

/** Result of an offline VTA administrator grant. */
export interface GrantAdminResult {
  did: string
  status: string
  /** The DID was already in the VTA's ACL; nothing changed. Not an error. */
  already_present?: boolean
  /** The grant landed, but snapshot synchronization or restart needs attention. */
  warning?: string
}

export interface VtaAclEntry {
  did: string
  role: string
  label?: string
  contexts: string
  created_at: string
}

export interface SessionAcl {
  entries: VtaAclEntry[]
  synced_at: string | null
  warning?: string
}

export interface AdminSessionsPage {
  items: AdminSetupSession[]
  total: number
  page: number
  page_size: number
  log_source: LogSource
  /** Distinct statuses matching search and mode, independent of the active status filter. */
  statuses: SetupStatus[]
}

export interface DashboardNode {
  name: string
  /** False for cordoned/tainted nodes — excluded from capacity estimates. */
  schedulable: boolean
  cpu_allocatable_millis: number
  cpu_requested_millis: number
  cpu_used_millis: number
  mem_allocatable_bytes: number
  mem_requested_bytes: number
  mem_used_bytes: number
}

export interface DashboardStorageNode {
  name: string
  /** False when the Longhorn node or all of its disks have allowScheduling off. */
  schedulable: boolean
  maximum_bytes: number
  reserved_bytes: number
  scheduled_bytes: number
  available_bytes: number
  schedulable_bytes: number
}

export interface DashboardEstimate {
  /** Placement-simulated sessions that still fit — the authoritative number. */
  count: number
  by_cpu: number
  by_memory: number
  /** -1 when storage stats are unavailable. */
  by_storage: number
  limiting_resource: 'cpu' | 'memory' | 'storage'
  cpu_millis_per_session: number
  /** Planning cost based on the sum of component memory limits. */
  mem_bytes_per_session: number
  /** Includes the replica factor. */
  storage_bytes_per_session: number
}

export interface AdminDashboard {
  cluster: {
    cpu: { allocatable_millis: number; requested_millis: number; used_millis: number }
    memory: { allocatable_bytes: number; requested_bytes: number; used_bytes: number }
    storage: {
      maximum_bytes: number
      reserved_bytes: number
      scheduled_bytes: number
      available_bytes: number
      schedulable_bytes: number
      /** Bytes actually written across all Longhorn volumes (thin-provisioned actualSize). */
      data_written_bytes: number
      replica_count: number
    }
  }
  nodes: DashboardNode[]
  storage_nodes: DashboardStorageNode[] | null
  metrics_available: boolean
  metrics_source: 'prometheus' | 'kubernetes' | 'unavailable'
  metrics_warning?: string
  storage_available: boolean
  estimates: { vta_only: DashboardEstimate; full_stack: DashboardEstimate }
}

export type DashboardMetricsSource = 'auto' | 'prometheus' | 'kubernetes'

export type PlacementMode = 'disabled' | 'canary' | 'enabled'
export type PlacementPlanKind = 'reconcile' | 'relocate'

export interface PlacementNode {
  name: string
  schedulable: boolean
  memory_state: 'green' | 'yellow' | 'orange' | 'hot' | 'unknown' | ''
  eligible: boolean
  memory_allocatable_bytes: number
  memory_requested_bytes: number
  memory_used_bytes: number
  memory_reserved_bytes: number
  vta_only_pods: number
  metrics_available: boolean
}

export interface PlacementStorageIdentity {
  pvc_name: string
  pvc_uid: string
  pv_name: string
  pv_uid: string
  csi_volume_handle: string
  longhorn_volume: string
  longhorn_state: string
  longhorn_robustness: string
  last_backup_name?: string
  last_backup_at?: string
}

export interface PlacementWorkload {
  session_id: number
  vta_name: string
  namespace: string
  deployment_name: string
  deployment_uid: string
  pod_name?: string
  pod_uid?: string
  node_name?: string
  ready: boolean
  gated: boolean
  memory_request_bytes: number
  storage: PlacementStorageIdentity
}

export interface PlacementOverview {
  mode: PlacementMode
  nodes: PlacementNode[]
  workloads: PlacementWorkload[]
}

export interface PlacementPlanItem {
  session_id: number
  target_node: string
}

export interface PlacementPreviewItem extends PlacementPlanItem {
  vta_name: string
  source_node: string
  p95_memory_bytes: number
  projected_memory_percent: number
  allowed: boolean
  reason?: string
}

export interface PlacementTask {
  id: number
  session_id: number
  source_node: string
  target_node: string
  state: string
  error_msg?: string
  updated_at: string
}

export interface PlacementPlan {
  id: number
  kind: PlacementPlanKind | 'provision'
  status: 'running' | 'paused' | 'completed' | 'cancelled'
  error_msg?: string
  created_at: string
  updated_at: string
  tasks?: PlacementTask[]
}

export interface PoolCounts {
  total: number
  creating: number
  waiting: number
  claiming: number
  activating: number
  running: number
  failed: number
  deleting: number
  available: number
  reserved: number
  handed_out: number
  failed_unclaimed: number
}

export interface PoolSession {
  session_id: number
  user_id: number
  vta_name: string
  status: SetupStatus
  error_msg?: string
  url: string
  claimed: boolean
  cleanable: boolean
  claim_state?: MobileConnection['status']
}

export interface PoolBatch {
  id: number
  label: string
  purpose: 'admin_station' | 'public_signup'
  requested_count: number
  vta_image?: string
  created_at: string
  public_signup_enabled_at?: string
  counts: PoolCounts
  sessions?: PoolSession[]
}

export interface PublicPoolClaim {
  server_time: string
  platform_vtc?: {
    did: string
    url: string
  }
  connection: {
    request_id: string
    status: MobileConnection['status']
    vta_did?: string
    expires_at: string
    confirm_by?: string
    trigger_link?: string
    claim_check?: string
    error?: string
  }
}

export interface PoolClaim {
  batch_id: number
  session_id: number
  vta_name: string
  enabled: boolean
  server_time: string
  connection: MobileConnection
}

export type UpgradeComponent = 'vta' | 'mediator' | 'dids' | 'vtc' | 'trust-registry'
export const ALL_COMPONENTS: UpgradeComponent[] = ['vta', 'mediator', 'dids', 'vtc', 'trust-registry']

/**
 * One selectable image from the registry. Only immutable `<version>-<sha>`
 * tags are listed; the moving tags are reported as flags on the row they
 * currently point to.
 */
export interface ImageOption {
  tag: string
  image: string
  /** The last tagged release — the default choice. */
  latest?: boolean
  /** The last green nightly build. */
  nightly?: boolean
  /** The last main-branch build. */
  main?: boolean
  /**
   * The image an admin pinned as the user-facing default. Absent when none is
   * pinned or the pinned image is no longer listed, in which case the create
   * form falls back to `latest`.
   */
  default?: boolean
  /** Image creation time, RFC 3339 UTC; absent when the registry didn't say. */
  created?: string
}
/** Admin-pinned default image per component; components without a pin are omitted. */
export interface ImageDefaults {
  images: Partial<Record<UpgradeComponent, string>>
}
export type UpgradeBatchStatus = 'running' | 'paused' | 'completed' | 'cancelled'
export type UpgradeTaskStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped' | 'rolling_back' | 'rolled_back' | 'rollback_failed'

export interface UpgradeTarget {
  session_id: string
  vta_name: string
  component: UpgradeComponent
  from_image: string
  to_image?: string
}

export interface UpgradeSkipped {
  session_id: string
  component?: UpgradeComponent
  reason: string
}

export interface UpgradeBatchSummary {
  id: number
  /** Who started the batch — 'user' for a self-service session upgrade. */
  initiator: 'admin' | 'user'
  components: UpgradeComponent[]
  concurrency: number
  status: UpgradeBatchStatus
  task_counts: Record<string, number>
  created_at: string
  updated_at: string
}

export interface UpgradeTaskItem {
  session_id: string
  vta_name?: string
  component: UpgradeComponent
  from_image: string
  to_image: string
  status: UpgradeTaskStatus
  error_msg?: string
  updated_at: string
}

export interface UpgradeBatchDetail {
  id: number
  initiator: 'admin' | 'user'
  components: UpgradeComponent[]
  status: UpgradeBatchStatus
  created_at: string
  tasks: UpgradeTaskItem[]
}

// One self-service image change of the user's own session. `paused` means it
// stopped on a task failure — the failed task's error_msg says why.
export interface SessionUpgradeTask {
  component: UpgradeComponent
  from_image: string
  to_image: string
  status: UpgradeTaskStatus
  error_msg?: string
  updated_at: string
}

export interface SessionUpgrade {
  id: number
  status: UpgradeBatchStatus
  components: UpgradeComponent[]
  created_at: string
  tasks: SessionUpgradeTask[]
}

export interface MaintenanceState {
  enabled: boolean
  message: string
  enabled_at?: string
  updated_at: string
}

export interface MaintenanceOperation {
  operation_type: string
  target: string
  started_at: string
}

export interface MaintenanceSnapshot extends MaintenanceState {
  can_enable: boolean
  active_operations: MaintenanceOperation[]
}

export interface ApiError extends Error {
  status: number
  /**
   * The API's machine-readable refusal code, where it sends one (connection
   * bundles, create availability). Carried alongside `message` so callers can
   * map to their own copy — the server's `detail` sentence is the fallback, not
   * the only option.
   */
  reason?: string
  validationErrors?: Record<string, string>
  rolledBack?: boolean
  available?: number
  skipped?: UpgradeSkipped[]
}

function apiError(msg: string, status: number, reason?: string, extra?: Partial<ApiError>): ApiError {
  return Object.assign(new Error(msg), { status, reason }, extra) as ApiError
}

async function req<T>(
  method: string,
  path: string,
  body?: unknown,
  dispatchUnauthorized = true,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const headers: Record<string, string> = { ...extraHeaders }
  if (body) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return null as T
  const data = await res.json().catch(() => ({ error: res.statusText }))
  if (!res.ok) {
    if (res.status === 401 && dispatchUnauthorized) window.dispatchEvent(new Event('vtafarm:unauthorized'))
    if (data.reason === 'maintenance_mode') window.dispatchEvent(new Event('vtafarm:maintenance'))
    throw apiError(data.error ?? 'Request failed', res.status, data.reason, {
      validationErrors: data.validation_errors,
      rolledBack: data.rolled_back,
      available: data.available,
      skipped: data.skipped,
    })
  }
  return data as T
}

// Like req, but the body is a zip; only the error path is still JSON.
async function download(path: string, fallbackName: string): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, { method: 'GET', credentials: 'include' })
  if (!res.ok) {
    const data = await res.json().catch(() => ({ error: res.statusText }))
    if (res.status === 401) window.dispatchEvent(new Event('vtafarm:unauthorized'))
    throw apiError(data.error ?? 'Download failed', res.status, data.reason)
  }

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = filenameFromDisposition(res.headers.get('Content-Disposition')) ?? fallbackName
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    // Revoking synchronously cancels the download in Safari.
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }
}

function filenameFromDisposition(header: string | null): string | undefined {
  if (!header) return undefined
  const match = /filename="?([^";]+)"?/.exec(header)
  return match?.[1]
}

export const api = {
  maintenanceStatus: () => req<MaintenanceState>('GET', '/api/v1/status/maintenance', undefined, false),

  // ── Public pooled VTA signup ────────────────────────────────────────────────
  createPublicPoolClaim: (accessToken: string) =>
    req<PublicPoolClaim>('POST', '/api/v1/public/pool-claims', undefined, false, { 'X-VTA-Claim-Token': accessToken }),
  getPublicPoolClaim: (requestID: string, accessToken: string) =>
    req<PublicPoolClaim>('GET', `/api/v1/public/pool-claims/${encodeURIComponent(requestID)}`, undefined, false, { 'X-VTA-Claim-Token': accessToken }),
  confirmPublicPoolClaim: (requestID: string, accessToken: string) =>
    req<PublicPoolClaim>('POST', `/api/v1/public/pool-claims/${encodeURIComponent(requestID)}/confirm`, undefined, false, { 'X-VTA-Claim-Token': accessToken }),
  rejectPublicPoolClaim: (requestID: string, accessToken: string) =>
    req<PublicPoolClaim>('POST', `/api/v1/public/pool-claims/${encodeURIComponent(requestID)}/reject`, undefined, false, { 'X-VTA-Claim-Token': accessToken }),

  // ── Auth — User ──────────────────────────────────────────────────────────────
  userPasskeyLoginBegin: () =>
    req<{ session_id: string; publicKey: unknown }>('POST', '/api/v1/auth/user/passkey/begin'),
  userPasskeyLoginComplete: (sessionId: string, credential: unknown) =>
    req<{ token: string; user: UserInfo }>('POST', `/api/v1/auth/user/passkey/complete?session_id=${encodeURIComponent(sessionId)}`, credential),
  userLogout: () => req<null>('POST', '/api/v1/auth/user/logout'),

  listWalletLoginBindings: () => req<WalletLoginBinding[]>('GET', '/api/v1/user/wallet-login-bindings'),
  revokeWalletLoginBinding: (id: number) => req<null>('DELETE', `/api/v1/user/wallet-login-bindings/${id}`),

  // ── Auth — Admin ─────────────────────────────────────────────────────────────
  adminPasskeyLoginBegin: () =>
    req<{ session_id: string; publicKey: unknown }>('POST', '/api/v1/auth/admin/passkey/begin'),
  adminPasskeyLoginComplete: (sessionId: string, credential: unknown) =>
    req<{ token: string; user: UserInfo }>('POST', `/api/v1/auth/admin/passkey/complete?session_id=${encodeURIComponent(sessionId)}`, credential),
  adminLogout: () => req<null>('POST', '/api/v1/auth/admin/logout'),

  // ── Admin enrollment ─────────────────────────────────────────────────────────
  validateEnrollToken: (token: string) =>
    req<{ valid: boolean; expires_at: string }>('GET', `/api/v1/admin/enroll/${token}`),
  enrollAdmin: (token: string) =>
    req<{ id: number; unique_id: string; token: string }>('POST', `/api/v1/admin/enroll/${token}`),

  // ── Admin passkeys ───────────────────────────────────────────────────────────
  adminPasskeyRegisterBegin: () =>
    req<{ publicKey: unknown }>('POST', '/api/v1/admin/passkeys/register/begin'),
  adminPasskeyRegisterComplete: (name: string, credential: unknown) =>
    req<{ id: number; name: string }>('POST', `/api/v1/admin/passkeys/register/complete?name=${encodeURIComponent(name)}`, credential),
  listAdminPasskeys: () => req<PasskeyRecord[]>('GET', '/api/v1/admin/passkeys'),
  deleteAdminPasskey: (id: number) => req<null>('DELETE', `/api/v1/admin/passkeys/${id}`),

  // ── Admin management ─────────────────────────────────────────────────────────
  listAdmins: () => req<AdminRecord[]>('GET', '/api/v1/admin/admins'),
  createAdminEnrollmentToken: () =>
    req<{ enrollment_token: string; enrollment_expires: string }>('POST', '/api/v1/admin/admins'),

  // ── User management ──────────────────────────────────────────────────────────
  listUsers: () => req<User[]>('GET', '/api/v1/admin/users'),
  setUserFullstackAccess: (id: string, fullstackAccess: boolean) =>
    req<{ id: string; fullstack_access: boolean }>('PUT', `/api/v1/admin/users/${id}/fullstack-access`, { fullstack_access: fullstackAccess }),

  // ── Admin — dashboard ────────────────────────────────────────────────────────
  adminDashboard: (source: DashboardMetricsSource = 'auto') =>
    req<AdminDashboard>('GET', `/api/v1/admin/dashboard?source=${source}`),
  adminMaintenanceStatus: () => req<MaintenanceSnapshot>('GET', '/api/v1/admin/maintenance'),
  setMaintenanceMode: (enabled: boolean, message: string) =>
    req<MaintenanceSnapshot>('PUT', '/api/v1/admin/maintenance', { enabled, message }),

  // ── Admin — Kubernetes workload placement ─────────────────────────────────
  placementOverview: () => req<PlacementOverview>('GET', '/api/v1/admin/placement'),
  previewPlacement: (kind: PlacementPlanKind, items: PlacementPlanItem[] = [], all = false) =>
    req<{ mode: PlacementMode; items: PlacementPreviewItem[] }>('POST', '/api/v1/admin/placement/preview', { kind, items, all }),
  createPlacementPlan: (kind: PlacementPlanKind, items: PlacementPlanItem[] = [], all = false) =>
    req<{ plan: PlacementPlan; items: PlacementPreviewItem[] }>('POST', '/api/v1/admin/placement/plans', { kind, items, all }),
  listPlacementPlans: (page = 1, pageSize = 10) =>
    req<{ plans: PlacementPlan[]; total: number; page: number; page_size: number; has_running_plan: boolean }>(
      'GET',
      `/api/v1/admin/placement/plans?page=${page}&page_size=${pageSize}`,
    ),
  getPlacementPlan: (id: number) => req<PlacementPlan>('GET', `/api/v1/admin/placement/plans/${id}`),
  cancelPlacementPlan: (id: number) => req<null>('POST', `/api/v1/admin/placement/plans/${id}/cancel`),
  retryPlacementTask: (planID: number, taskID: number, targetNode?: string) =>
    req<null>('POST', `/api/v1/admin/placement/plans/${planID}/tasks/${taskID}/retry`, targetNode ? { target_node: targetNode } : undefined),
  rollbackPlacementTask: (planID: number, taskID: number) =>
    req<null>('POST', `/api/v1/admin/placement/plans/${planID}/tasks/${taskID}/rollback`),

  // ── Admin — pooled VTA inventory ────────────────────────────────────────────
  listPoolBatches: () => req<PoolBatch[]>('GET', '/api/v1/admin/pool-batches'),
  getPoolBatch: (id: number) => req<PoolBatch>('GET', `/api/v1/admin/pool-batches/${id}`),
  createPoolBatch: (label: string, count: number, vta_image: string, purpose: PoolBatch['purpose'], idempotencyKey: string) =>
    req<PoolBatch>('POST', '/api/v1/admin/pool-batches', { label, count, vta_image, purpose }, true, {
      'Idempotency-Key': idempotencyKey,
    }),
  addPoolInventory: (batchID: number, count: number, idempotencyKey: string) =>
    req<PoolBatch>('POST', `/api/v1/admin/pool-batches/${batchID}/inventory`, { count }, true, { 'Idempotency-Key': idempotencyKey }),
  enablePoolPublicSignup: (batchID: number) =>
    req<PoolBatch>('POST', `/api/v1/admin/pool-batches/${batchID}/public-signup`),
  disablePoolPublicSignup: (batchID: number) =>
    req<PoolBatch>('DELETE', `/api/v1/admin/pool-batches/${batchID}/public-signup`),
  cleanupPoolBatch: (batchID: number) =>
    req<{ batch_id: number; session_ids: number[]; status: 'deleting' } | null>('DELETE', `/api/v1/admin/pool-batches/${batchID}`),
  reservePoolClaim: (batchID: number) =>
    req<PoolClaim>('POST', `/api/v1/admin/pool-batches/${batchID}/claims`),
  getPoolClaim: (requestID: string) =>
    req<PoolClaim>('GET', `/api/v1/admin/pool-claims/${encodeURIComponent(requestID)}`),
  confirmPoolClaim: (requestID: string) =>
    req<PoolClaim>('POST', `/api/v1/admin/pool-claims/${encodeURIComponent(requestID)}/confirm`),
  rejectPoolClaim: (requestID: string) =>
    req<PoolClaim>('POST', `/api/v1/admin/pool-claims/${encodeURIComponent(requestID)}/reject`),
  cleanupPoolSessions: (sessionIDs: number[]) =>
    req<{ session_ids: number[]; status: 'deleting' }>('POST', '/api/v1/admin/pool-sessions/cleanup', { session_ids: sessionIDs }),
  retryPoolSession: (sessionID: number) =>
    req<{ session_id: number; status: 'pool_creating' | 'provisioning' }>('POST', `/api/v1/admin/pool-sessions/${sessionID}/retry`),

  // ── Admin — setup sessions ───────────────────────────────────────────────────
  adminListSessions: (page = 1, filters: { name?: string; mode?: string; query?: string; status?: SetupStatus; pageSize?: number } = {}) => {
    const params = new URLSearchParams({ page: String(page) })
    if (filters.name) params.set('vta_name', filters.name)
    if (filters.mode) params.set('mode', filters.mode)
    if (filters.query) params.set('q', filters.query)
    if (filters.status) params.set('status', filters.status)
    if (filters.pageSize) params.set('page_size', String(filters.pageSize))
    return req<AdminSessionsPage>('GET', `/api/v1/admin/setup-sessions?${params}`)
  },
  adminResourceDefaults: () => req<ResourceDefaults>('GET', '/api/v1/admin/resource-defaults'),
  adminSaveResourceDefaults: (resources: Array<{ component: UpgradeComponent; cpu_request: string; cpu_limit: string; memory_request: string; memory_limit: string; storage_size: string }>) =>
    req<ResourceDefaults>('PUT', '/api/v1/admin/resource-defaults', { resources }),
  adminImageDefaults: () => req<ImageDefaults>('GET', '/api/v1/admin/image-defaults'),
  /**
   * Saves the listed components' defaults together (all or nothing); unlisted
   * components are untouched. An empty image clears that pin so pickers follow
   * `latest` again.
   */
  adminSaveImageDefaults: (images: Partial<Record<UpgradeComponent, string>>) =>
    req<ImageDefaults>('PUT', '/api/v1/admin/image-defaults', { images }),
  adminGetSession: (id: string) =>
    req<SetupSession & { session_number: number; owner: string }>('GET', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}`),
  adminGetSessionConfig: (id: string, component: UpgradeComponent) =>
    req<{ content: string }>('GET', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/config?component=${component}`),
  adminGetSessionTrustRegistry: (id: string) =>
    req<TrustRegistryState>('GET', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/trust-registry`),
  adminComponentVolume: (id: string, component: UpgradeComponent) =>
    req<ComponentVolume>('GET', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/components/${component}/volume`),
  adminExpandComponentVolume: (id: string, component: UpgradeComponent, sizeMi: number) =>
    req<ComponentVolume>('PATCH', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/components/${component}/volume`, { size_mi: sizeMi }),
  adminSessionResources: (id: string) =>
    req<AdminSessionResources>('GET', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/resources`),
  adminResourceUsage: (sessionIds: string[], memoryPeakOnly = false) =>
    req<WorkloadUsage>('POST',
      '/api/v1/admin/setup-sessions/resources/usage', { session_ids: sessionIds, memory_peak_only: memoryPeakOnly }),
  adminApplySessionResources: (
    sessionIds: string[],
    resources: Array<{ component: UpgradeComponent; cpu_request: string; cpu_limit: string; memory_request: string; memory_limit: string }>,
    keepMemoryLimits?: Record<string, UpgradeComponent[]>,
  ) => req<{ results: ResourceApplyResult[] }>('PUT', '/api/v1/admin/setup-sessions/resources', {
    session_ids: sessionIds,
    keep_memory_limits: keepMemoryLimits,
    resources,
  }),
  adminListImages: (component: UpgradeComponent = 'vta') =>
    req<ImageOption[]>('GET', `/api/v1/admin/setup/images?component=${component}`),
  adminRecoverSession: (id: string, components: Array<{ component: UpgradeComponent; image: string }>) =>
    req<{ status: SetupStatus; components: Array<{ component: UpgradeComponent; image: string }> }>(
      'POST', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/recover`, { components }),
  /** Admin-cookie twin of `domainInfo` — the admin panel holds a different cookie. */
  adminDomainInfo: () => req<DomainInfo>('GET', '/api/v1/admin/setup/domain-info'),
  /**
   * Resumes any session parked at `awaiting_admin_did`. The admin-cookie twin
   * of `provisionAdmin`, and the only way to resume the platform stack — its
   * owner is a passkey-less system account, so the user-facing route can never
   * be called for it.
   */
  adminProvisionAdmin: (id: string, admin_did: string) =>
    req<{ status: string }>('POST', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/admin`, { admin_did }),
  // Admin twins of the post-provisioning actions. Without them an admin can see
  // the platform stack's single-use enrollment and install links but never
  // acknowledge or reissue one — which is most of finishing the stack.
  adminReissueDidsEnroll: (id: string) =>
    req<{ dids_admin_enroll_url: string; dids_admin_enroll_claim_code: string; dids_admin_did: string }>('POST', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/dids/reissue-enroll`),
  adminAckDidsEnroll: (id: string) =>
    req<{ dids_enroll_used: boolean }>('POST', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/dids/enroll-ack`),
  adminReissueVtcInstall: (id: string) =>
    req<{ install_url: string; claim_code: string }>('POST', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/vtc/reissue-install`),
  adminAckVtcInstall: (id: string) =>
    req<{ vtc_install_used: boolean }>('POST', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/vtc/install-ack`),
  /**
   * Tears down any user's session — irreversible. Gate behind a confirmation.
   *
   * `confirm` is the platform stack's label, and the API *requires* it for
   * that one session (400 without it): deleting it takes every `vta_only`
   * session's mediator and DID host with it. Don't reimplement that guard
   * client-side only.
   */
  adminDeleteSession: (id: string, confirm?: string) =>
    req<null>('DELETE', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}`, confirm ? { confirm } : undefined),

  // ── Admin — VTA provisioning load tests ────────────────────────────────────
  listLoadTests: () => req<LoadTestRun[]>('GET', '/api/v1/admin/load-tests'),
  getLoadTest: (id: number) => req<LoadTestRun>('GET', `/api/v1/admin/load-tests/${id}`),
  createLoadTest: (count: number, vta_image: string) =>
    req<{ id: number; status: LoadTestStatus }>('POST', '/api/v1/admin/load-tests', { count, vta_image }),
  checkLoadTest: (id: number) =>
    req<LoadTestCheck>('POST', `/api/v1/admin/load-tests/${id}/check`),
  deleteLoadTest: (id: number) =>
    req<{ id: number; status: LoadTestStatus } | null>('DELETE', `/api/v1/admin/load-tests/${id}`),

  // Admin twins of exportSessionConfigs/-Logs — any user's session.
  adminExportSessionConfigs: (id: string) =>
    download(`/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/export/configs`, `${id}-configs.zip`),
  adminExportSessionLogs: (id: string, range: LogRange) =>
    download(`/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/export/logs?range=${range}`, `${id}-logs.zip`),

  // ── Admin — platform stack ───────────────────────────────────────────────────
  // The farm's own full stack under our zone's fixed labels. Created whole —
  // domain row, DNS, session — by one action; this is the only route that can
  // mint a domains row for our own zone.
  getPlatformStack: () => req<PlatformStack>('GET', '/api/v1/admin/platform-stack'),
  getPlatformStackConfig: (component: UpgradeComponent) =>
    req<{ content: string }>('GET', `/api/v1/admin/platform-stack/config?component=${component}`),
  validatePlatformStackConfig: (component: UpgradeComponent, content: string) =>
    req<{ valid: true }>('POST', '/api/v1/admin/platform-stack/config/validate', { component, content }),
  applyPlatformStackConfig: (component: UpgradeComponent, content: string) =>
    req<{ status: 'applied' | 'unchanged'; validated?: boolean }>('PUT', '/api/v1/admin/platform-stack/config', { component, content }),
  /** Super Admin entries from the last complete ACL snapshot. Reading causes no downtime. */
  getPlatformStackAdmins: (force = false) =>
    req<SessionAcl>('GET', `/api/v1/admin/platform-stack/admins${force ? `?refresh=${Date.now()}` : ''}`),
  /**
   * Add a co-admin as **unrestricted super admin** — the same authority the
   * stack's first admin got.
   *
   * **Stops the VTA for 60–120s** and blocks for the whole window, so give it a
   * generous client timeout and disable the form. A 409 means either this DID
   * already has a grant or another admin holds the window; both are retryable
   * and neither indicates damage.
   *
   * `label` is optional. When present, it survives PNM's first-connect key
   * rotation and remains the human-readable name in the ACL.
   *
   * There is no revoke counterpart by design — removal is
   * `pnm acl delete <did>` against the running VTA.
   */
  grantPlatformStackAdmin: (data: { did: string; label?: string }) =>
    req<GrantAdminResult>('POST', '/api/v1/admin/platform-stack/admins', data),
  refreshPlatformStackAdmins: () =>
    req<SessionAcl>('POST', '/api/v1/admin/platform-stack/admins/refresh'),
  // No admin_did: the stack runs exactly the sequence a user's session does and
  // parks at awaiting_admin_did, where adminProvisionAdmin resumes it. The DID
  // is minted locally by `pnm setup` from a VTA DID that doesn't exist yet.
  createPlatformStack: (data: {
    label?: string
    vta_image: string
    mediator_image: string
    dids_image: string
    vtc_image: string
    trust_registry_enabled?: boolean
    trust_registry_image?: string
    portable?: boolean
    pre_rotation_count?: number
  }) =>
    req<{ id: string; status: SetupStatus; label: string; domain: string; urls: SetupSessionUrls }>(
      'POST', '/api/v1/admin/platform-stack', data),

  // ── Admin — upgrade batches ──────────────────────────────────────────────────
  createUpgrade: (data: {
    components: Array<{ component: UpgradeComponent; image: string }>
    session_ids?: string[]
    all?: boolean
    dry_run?: boolean
  }) =>
    req<{ id?: number; status?: UpgradeBatchStatus; targets: UpgradeTarget[]; skipped: UpgradeSkipped[] }>(
      'POST', '/api/v1/admin/upgrades', data),
  listUpgrades: (activeOnly = false) =>
    req<UpgradeBatchSummary[]>('GET', `/api/v1/admin/upgrades${activeOnly ? '?active=true' : ''}`),
  getUpgrade: (id: number) => req<UpgradeBatchDetail>('GET', `/api/v1/admin/upgrades/${id}`),
  cancelUpgrade: (id: number) =>
    req<{ id: number; status: UpgradeBatchStatus }>('POST', `/api/v1/admin/upgrades/${id}/cancel`),
  resumeUpgrade: (id: number) =>
    req<{ id: number; status: UpgradeBatchStatus }>('POST', `/api/v1/admin/upgrades/${id}/resume`),

  // ── Invitations ──────────────────────────────────────────────────────────────
  createInvitation: () =>
    req<{ id: number; token: string; expires_at: string }>('POST', '/api/v1/admin/invitations'),
  listInvitations: () => req<Invitation[]>('GET', '/api/v1/admin/invitations'),
  validateInvitation: (token: string) =>
    req<{ valid: boolean; expires_at: string }>('GET', `/api/v1/invitations/${token}`),
  registerViaInvitation: (token: string) =>
    req<{ id: number; unique_id: string; token: string }>('POST', `/api/v1/invitations/${token}/register`),

  // ── Account recovery ─────────────────────────────────────────────────────────
  // Admin issues a 1-hour single-use login link for a user who lost their
  // passkey and delivers the URL out of band. Consuming it revokes all the
  // account's passkeys and sets the vtafarm_user cookie — follow with
  // passkeyRegisterBegin/Complete to give the account a fresh passkey.
  createRecoveryLink: (uniqueId: string) =>
    req<{ token: string; expires_at: string }>('POST', `/api/v1/admin/users/${uniqueId}/recovery-link`),
  validateRecovery: (token: string) =>
    req<{ valid: boolean; expires_at: string }>('GET', `/api/v1/recovery/${token}`),
  consumeRecovery: (token: string) =>
    req<{ id: number; unique_id: string; token: string }>('POST', `/api/v1/recovery/${token}`),

  // ── Signup ───────────────────────────────────────────────────────────────────
  // Creates (or, while it still has no passkey, resumes) the account for this
  // email and sets the vtafarm_user cookie — follow with passkeyRegisterBegin/
  // Complete to make the account reachable.
  signup: (email: string) =>
    req<{ id: number; unique_id: string; token: string }>('POST', '/api/v1/signup', { email }),

  // ── User passkeys ────────────────────────────────────────────────────────────
  passkeyRegisterBegin: () =>
    req<{ publicKey: unknown }>('POST', '/api/v1/user/passkeys/register/begin'),
  passkeyRegisterComplete: (name: string, credential: unknown) =>
    req<{ id: number; name: string }>('POST', `/api/v1/user/passkeys/register/complete?name=${encodeURIComponent(name)}`, credential),
  listPasskeys: () => req<PasskeyRecord[]>('GET', '/api/v1/user/passkeys'),
  deletePasskey: (id: number) => req<null>('DELETE', `/api/v1/user/passkeys/${id}`),
  getMe: () => req<{ id: string; email: string | null; fullstack_access: boolean; plan: 'free' | 'premium'; metrics_retention_days: 7 | 30; vta_count: number; vta_limit: number | null; created_at: string }>('GET', '/api/v1/user/me'),

  // ── Setup sessions ───────────────────────────────────────────────────────────
  listImages: (component: UpgradeComponent = 'vta') =>
    req<ImageOption[]>('GET', `/api/v1/setup/images?component=${component}`),
  sessionMetricsMeta: (id: string) =>
    req<MetricsMeta>('GET', `/api/v1/setup/${encodeURIComponent(id)}/metrics/meta`),
  sessionMetricsRange: (id: string, range: MetricsRange, target: MetricsTarget) => {
    const params = new URLSearchParams({ range, scope: target.scope })
    if (target.component) params.set('component', target.component)
    if (target.pod) params.set('pod', target.pod)
    return req<MetricsResponse>('GET', `/api/v1/setup/${encodeURIComponent(id)}/metrics/range?${params}`)
  },
  sessionMetricsLiveURL: (id: string, target: MetricsTarget) => {
    const params = new URLSearchParams({ scope: target.scope })
    if (target.component) params.set('component', target.component)
    if (target.pod) params.set('pod', target.pod)
    return `${API_BASE}/api/v1/setup/${encodeURIComponent(id)}/metrics/live?${params}`
  },
  sessionIncidents: (id: string, options: IncidentListOptions, admin = false) => {
    const params = new URLSearchParams({
      range: options.range,
      page: String(options.page),
      limit: String(options.limit),
    })
    if (options.status) params.set('status', options.status)
    if (options.resource) params.set('resource', options.resource)
    if (options.unread) params.set('unread', 'true')
    return req<IncidentList>('GET', `${admin ? '/api/v1/admin/setup-sessions' : '/api/v1/setup'}/${encodeURIComponent(id)}/incidents?${params}`)
  },
  markSessionIncidentRead: (id: string, incidentId: string, read: boolean) =>
    req<Incident>('PATCH', `/api/v1/setup/${encodeURIComponent(id)}/incidents/${encodeURIComponent(incidentId)}`, { read }),
  markSessionIncidentsRead: (id: string, input: MarkIncidentsReadInput) =>
    req<{ updated: number }>('PATCH', `/api/v1/setup/${encodeURIComponent(id)}/incidents/read`, input),
  markPlatformStackIncidentsRead: (input: MarkIncidentsReadInput) =>
    req<{ updated: number }>('PATCH', '/api/v1/admin/platform-stack/incidents/read', input),
  exportSessionIncidentLogs: (id: string, incidentId: string, admin = false) =>
    download(
      `${admin ? '/api/v1/admin/setup-sessions' : '/api/v1/setup'}/${encodeURIComponent(id)}/incidents/${encodeURIComponent(incidentId)}/logs`,
      `${id}-${incidentId}-logs.zip`,
    ),
  adminSessionMetricsMeta: (id: string) =>
    req<MetricsMeta>('GET', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/metrics/meta`),
  adminSessionMetricsRange: (id: string, range: MetricsRange, target: MetricsTarget) => {
    const params = new URLSearchParams({ range, scope: target.scope })
    if (target.component) params.set('component', target.component)
    if (target.pod) params.set('pod', target.pod)
    return req<MetricsResponse>('GET', `/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/metrics/range?${params}`)
  },
  adminSessionMetricsLiveURL: (id: string, target: MetricsTarget) => {
    const params = new URLSearchParams({ scope: target.scope })
    if (target.component) params.set('component', target.component)
    if (target.pod) params.set('pod', target.pod)
    return `${API_BASE}/api/v1/admin/setup-sessions/${encodeURIComponent(id)}/metrics/live?${params}`
  },
  // Remaining per-mode cluster capacity — the create screen uses this to show
  // "Unavailable" and disable the button before submitting.
  setupAvailability: () => req<SetupAvailability>('GET', '/api/v1/setup/availability'),
  inspectConnection: (did_hosting_did: string, mediator_did: string) =>
    req<ConnectionInspection>('POST', '/api/v1/setup/connection/inspect', { did_hosting_did, mediator_did }),
  didLogDownloadURL: (id: string) => `${API_BASE}/api/v1/setup/${encodeURIComponent(id)}/did-log`,
  validatePublishedDID: (id: string) =>
    req<{ valid: true; status: 'vta_setup_complete' }>('POST', `/api/v1/setup/${encodeURIComponent(id)}/did-log/validate`),
  // Environment hostname facts behind every hostname hint. Static per
  // deployment — see useDomainInfo() in portalUtils, which caches it.
  domainInfo: () => req<DomainInfo>('GET', '/api/v1/setup/domain-info'),
  listSessions: () => req<SetupSession[]>('GET', '/api/v1/setup'),
  createSession: (data: {
    mode: SetupMode
    vta_image: string
    vta_name?: string
    admin_did?: string
    portable?: boolean
    pre_rotation_count?: number
    did_hosting_did?: string
    mediator_did?: string
    mediator_image?: string
    dids_image?: string
    vtc_image?: string
    trust_registry_image?: string
    vtc_name?: string
    trust_registry_enabled?: boolean
    /** A verified custom domain. Omitted → managed. full_stack only. */
    domain_id?: number
    /**
     * Replaces vta_name/vtc_name on a custom domain, where the four labels are
     * fixed and no user-chosen name reaches a hostname. Mutually exclusive
     * with them — sending both is a 400.
     */
    label?: string
  }) => req<{ id: string; status: string; url?: string; urls?: SetupSessionUrls }>('POST', '/api/v1/setup', data),

  // ── Domains ──────────────────────────────────────────────────────────────────
  // A zone the user owns, verified on its own page before any session exists.
  // Every route 404s while CUSTOM_DOMAIN_ENABLED is off on the API.
  listDomains: () => req<Domain[]>('GET', '/api/v1/domains'),
  attachDomain: (domain: string) => req<Domain>('POST', '/api/v1/domains', { domain }),
  // Resolves live and promotes to verified when everything passes, so polling
  // it surfaces a fix made in another tab. Cheap once verified — no lookups.
  getDomain: (id: number) => req<Domain>('GET', `/api/v1/domains/${id}`),
  // A failing check is a 200 with per-record detail, not an error — it's the
  // normal path and must not be rendered as one.
  verifyDomain: (id: number) => req<Domain>('POST', `/api/v1/domains/${id}/verify`),
  deleteDomain: (id: number) => req<null>('DELETE', `/api/v1/domains/${id}`),
  getTrustRegistry: (id: string) => req<TrustRegistryState>('GET', `/api/v1/setup/${encodeURIComponent(id)}/trust-registry`),
  enableTrustRegistry: (id: string, image: string) => req<TrustRegistryState>('POST', `/api/v1/setup/${encodeURIComponent(id)}/trust-registry`, { image }),
  adminGetTrustRegistry: () => req<TrustRegistryState>('GET', '/api/v1/admin/platform-stack/trust-registry'),
  adminEnableTrustRegistry: (image: string) => req<TrustRegistryState>('POST', '/api/v1/admin/platform-stack/trust-registry', { image }),
  setPublicREST: (id: string, enabled: boolean) =>
    req<PublicRESTAccess>('PUT', `/api/v1/setup/${encodeURIComponent(id)}/public-rest`, { enabled }),
  getSession: (id: string) => req<SetupSession>('GET', `/api/v1/setup/${id}`),
  restartSessionService: (id: string, component: UpgradeComponent, admin = false) =>
    req<void>('POST', `${admin ? '/api/v1/admin/setup-sessions' : '/api/v1/setup'}/${encodeURIComponent(id)}/components/${component}/restart`),
  recoverSession: (id: string, components: Array<{ component: UpgradeComponent; image: string }>) =>
    req<{ status: SetupStatus; components: Array<{ component: UpgradeComponent; image: string }> }>(
      'POST', `/api/v1/setup/${encodeURIComponent(id)}/recover`, { components }),
  getStackConfig: (id: string, component: UpgradeComponent) =>
    req<{ content: string }>('GET', `/api/v1/setup/${encodeURIComponent(id)}/config?component=${component}`),
  validateStackConfig: (id: string, component: UpgradeComponent, content: string) =>
    req<{ valid: true }>('POST', `/api/v1/setup/${encodeURIComponent(id)}/config/validate`, { component, content }),
  applyStackConfig: (id: string, component: UpgradeComponent, content: string) =>
    req<{ status: 'applied' | 'unchanged'; validated?: boolean }>(
      'PUT', `/api/v1/setup/${encodeURIComponent(id)}/config`, { component, content }),
  deleteSession: (id: string) => req<null>('DELETE', `/api/v1/setup/${id}`),
  // Read from the running pods; the configs archive carries credentials.
  exportSessionConfigs: (id: string) =>
    download(`/api/v1/setup/${encodeURIComponent(id)}/export/configs`, `${id}-configs.zip`),
  exportSessionLogs: (id: string, range: LogRange) =>
    download(`/api/v1/setup/${encodeURIComponent(id)}/export/logs?range=${range}`, `${id}-logs.zip`),
  getMobileConnection: (id: string) =>
    req<MobileConnectionState>('GET', `/api/v1/setup/${id}/mobile-connections/current`),
  createMobileConnection: (id: string) =>
    req<MobileConnectionState>('POST', `/api/v1/setup/${id}/mobile-connections`),
  refreshMobileConnection: (id: string, requestId: string) =>
    req<MobileConnectionState>('POST', `/api/v1/setup/${id}/mobile-connections/${requestId}/refresh`),
  cancelMobileConnection: (id: string, requestId: string) =>
    req<MobileConnectionState>('DELETE', `/api/v1/setup/${id}/mobile-connections/${requestId}`),
  confirmMobileConnection: (id: string, requestId: string) =>
    req<MobileConnectionState>('POST', `/api/v1/setup/${id}/mobile-connections/${requestId}/confirm`),
  rejectMobileConnection: (id: string, requestId: string) =>
    req<MobileConnectionState>('POST', `/api/v1/setup/${id}/mobile-connections/${requestId}/reject`),
  provisionAdmin: (id: string, admin_did: string) =>
    req<{ status: string }>('POST', `/api/v1/setup/${id}/admin`, { admin_did }),
  // Link another PNM to an already-running VTA. Unlike provisionAdmin, this
  // adds an administrator without advancing the session setup pipeline.
  addSessionAdmin: (id: string, admin_did: string) =>
    req<GrantAdminResult>('POST', `/api/v1/setup/${encodeURIComponent(id)}/admins`, { admin_did }),
  getSessionAcl: (id: string, force = false) =>
    req<SessionAcl>('GET', `/api/v1/setup/${encodeURIComponent(id)}/admins${force ? `?refresh=${Date.now()}` : ''}`),
  refreshSessionAcl: (id: string) =>
    req<SessionAcl>('POST', `/api/v1/setup/${encodeURIComponent(id)}/admins/refresh`),
  // Self-service upgrade/downgrade of the caller's own session — the backend
  // only ever matches sessions owned by the authenticated user.
  createSessionUpgrade: (id: string, components: Array<{ component: UpgradeComponent; image: string }>) =>
    req<SessionUpgrade>('POST', `/api/v1/setup/${id}/upgrade`, { components }),
  getSessionUpgrade: (id: string) => req<SessionUpgrade | null>('GET', `/api/v1/setup/${id}/upgrade`),
  changeSessionUpgrade: (id: string, batchId: number, action: 'cancel' | 'resume') =>
    req<{ id: number; status: UpgradeBatchStatus }>('POST', `/api/v1/setup/${id}/upgrade/${batchId}/${action}`),
  reissueDidsEnroll: (id: string) =>
    req<{ dids_admin_enroll_url: string; dids_admin_enroll_claim_code: string; dids_admin_did: string }>('POST', `/api/v1/setup/${id}/dids/reissue-enroll`),
  ackDidsEnroll: (id: string) =>
    req<{ dids_enroll_used: boolean }>('POST', `/api/v1/setup/${id}/dids/enroll-ack`),
  reissueVtcInstall: (id: string) =>
    req<{ install_url: string; claim_code: string }>('POST', `/api/v1/setup/${id}/vtc/reissue-install`),
  ackVtcInstall: (id: string) =>
    req<{ vtc_install_used: boolean }>('POST', `/api/v1/setup/${id}/vtc/install-ack`),
}
