# Changelog

## [v0.25.3] - 2027-01-01

### Added

- When the platform stack is running, admins can use the **Incidents** tab
  to see the unread count and mark selected or all incidents as read.
  All admins share the same read status.
- Session and platform stack incident lists have an **Unread only** filter
  that stays in the URL when you share a link.

### Changed

- Session incident lists now default to all time instead of the last 24 hours.
- CPU throttling incidents show the alert message and distinguish the
  percentage of throttled scheduling periods from CPU usage.

Requires vtafarm-api 0.25.4.

## [v0.25.2] - 2026-12-28

### Changed

- Updated Radix UI, tw-animate-css, Vite, the Vite React plugin and ESLint.

Requires vtafarm-api 0.25.1.

## [v0.25.1] - 2026-12-23

### Added

- Owners of running, Farm-hosted VTA-only agents can disable public REST
  access under **Settings → Public REST Access**. Enabling it requires
  Full Stack Access. After disabling it, owners must wait ten minutes
  before enabling it again.
- The portal shows progress, lets owners retry failed changes and displays
  the public URL once the Farm confirms access.

### Fixed

- Admin resource settings now interpret CPU values without a suffix as
  cores, so `0.25` and `250m` are equivalent.

Requires vtafarm-api 0.25.1.

## [v0.25.0] - 2026-12-13

### Changed

- VTA-only setup shows when the agent is queued and displays its DID once
  available. Connect to the agent by DID through its mediator.
- Session details hide empty domains, and deletion prompts mention DNS
  removal only when the Farm manages the records.
- Load test results show a health link only for agents with a hostname.

Requires vtafarm-api 0.25.0.

## [v0.24.2] - 2026-12-13

### Fixed

- Keyring download links and QR codes in Get Started and the portal now
  point to Tessero's TestFlight and Google Play listings.

Requires vtafarm-api 0.24.1.

## [v0.24.1] - 2026-12-10

### Added

- Session owners can resume a paused upgrade or cancel their own upgrade
  batch from the portal. Tasks already in progress finish after cancellation.
- Storage incidents show the requested volume size, usable capacity, used
  space, and remaining space when readings from the alert are available.

### Fixed

- Session metrics show space available for new writes and distinguish usable
  filesystem capacity from the requested volume size. Missing live readings
  no longer leave stale storage values in the summary.

Requires vtafarm-api 0.24.1.

## [v0.24.0] - 2026-12-10

### Added

- When editing resources for a single session, administrators can see each
  component's seven-day CPU and memory usage (95th percentile and peak),
  check its storage usage, and expand its persistent volume.
- Before applying a lower memory limit, administrators can review components
  whose seven-day peak exceeds the proposed limit or whose history is
  unavailable. Each flagged component keeps its current limit by default.

Requires vtafarm-api 0.24.0.

## [v0.23.3] - 2026-12-05

### Added

- Session owners can restart individual services from a running session's
  Settings tab. Administrators can do the same from a tenant session or
  from Platform Stack settings.

### Fixed

- Pool batch creation errors stay visible when the inventory refreshes.

Requires vtafarm-api 0.23.3.

## [v0.23.2] - 2026-12-03

### Added

- Administrators can open a session from the sessions list to inspect its
  configuration, metrics, incidents, and live logs. Returning to the list
  restores the search, filters, and page.

### Fixed

- Incident log download buttons stay accessible on narrow screens.

### Changed

- Updated React Router, Recharts, Vite, the Vite React plugin, and shadcn.

Requires vtafarm-api 0.23.2.

## [v0.23.1] - 2026-11-27

### Fixed

- Full Stack setup logs follow each Trust Registry sub-step so the current
  job's output remains visible while registry preparation progresses.
- Reissuing a DID Hosting enrollment after the original link is opened
  presents a separate backup administrator invite and its subject DID.

Requires vtafarm-api 0.23.1.

## [v0.23.0] - 2026-11-25

### Added

- Administrators can configure CPU requests and limits for component defaults
  and apply CPU and memory settings to existing sessions.
- Administrators can configure per-component PVC storage defaults for new
  deployments; existing PVCs remain unchanged.
- Session owners can inspect, filter, and mark resource and availability
  incidents as read, see active alerts alongside metrics, and download logs
  for an incident's time window.

Requires vtafarm-api 0.23.0.

## [v0.22.1] - 2026-11-24

### Changed

- Updated heading typography across the landing, onboarding, authentication,
  and portal views to match the site's sans-serif design.
- Updated React Router, Recharts, Tailwind Merge, ESLint, and TypeScript ESLint.

Requires vtafarm-api 0.22.0.

## [v0.22.0] - 2026-11-23

### Fixed

- Session metrics show concise, actionable messages when metrics are
  temporarily unavailable or historical data is incomplete, without exposing
  backend error details.

Requires vtafarm-api 0.22.0.

## [v0.21.4] - 2026-11-20

### Added

- Administrators can choose one, seven, or 30 days when exporting session
  logs, and log export views identify whether retained Loki history or current
  Kubernetes pod logs are available.

### Fixed

- Metrics charts use more visible grid lines in dark mode.
- Session metrics open on the VTA component by default and list it first
  instead of initially querying the entire stack.

Requires vtafarm-api 0.21.4.

## [v0.21.3] - 2026-11-19

### Added

- Session owners can choose how much retained log history to download, up to
  seven days for standard access or 30 days for Full Stack access.
- Administrators can configure memory requests and limits for every Platform
  Stack service and resume or cancel paused Platform Stack updates from its
  settings page.

### Fixed

- Long node names and their status indicators stay within workload placement
  cards.

Requires vtafarm-api 0.21.3.

## [v0.21.2] - 2026-11-18

### Fixed

- Restored distinct chart colors in dark mode.

Requires vtafarm-api 0.21.0.

## [v0.21.1] - 2026-11-18

### Changed

- Matched the look and feel of vta.farm across the landing page, sign-in and
  account setup flows, user portal, and administration pages.
- Updated Tailwind CSS, Vite, Lucide, TypeScript ESLint, and Recharts.

Requires vtafarm-api 0.21.0.

## [v0.21.0] - 2026-11-16

### Added

- Session owners can inspect live and historical CPU, memory, network, and
  persistent-storage metrics for an entire stack, component, or pod, with
  seven-day or 30-day history according to their access level.
- Administrators can inspect Platform Stack metrics and choose Prometheus or
  Kubernetes usage data on the cluster dashboard, including visible fallback
  status when the preferred source is unavailable.

### Fixed

- The metrics view reports when monitoring is not enabled instead of showing a
  generic service error.

Requires vtafarm-api 0.21.0.

## [v0.20.0] - 2026-11-12

### Added

- Administrators can enable maintenance mode with a custom user-facing
  message after active operations finish, and inspect any operations that
  prevent the mode from changing.
- Users see when maintenance mode is active, and workflows that create or
  modify VTAs remain unavailable until maintenance ends.

### Changed

- Image pickers preselect the configured default for every Platform Stack
  component, and administrators can update all five image defaults together.
- Updated Lucide, Tailwind CSS, shadcn, Vite, and ESLint globals dependencies.

Requires vtafarm-api 0.20.0.

## [v0.19.1] - 2026-11-09

### Fixed

- Placement plans offer cancellation only while queued tasks remain and no
  placement step is active.
- Platform Stack setup progress includes the Trust Registry phase only when it
  is enabled and continues to show Registry details after activation.

Requires vtafarm-api 0.19.2.

## [v0.19.0] - 2026-11-08

### Added

- Administrators can inspect cluster node headroom, VTA-only workload
  placement, scheduling readiness, and persistent storage health from the new
  Workload Placement page.
- Placement plans support exact-node selection or system recommendations,
  review before application, progress tracking, cancellation, retry, and
  rollback while respecting disabled, canary, and enabled activation modes.

Requires vtafarm-api 0.19.0.

## [v0.18.2] - 2026-11-05

### Changed

- Administrators can show 20, 50, 100, or 500 sessions per page, with the
  selected page size preserved in the URL.
- Bulk image upgrades target explicitly selected sessions and offer only the
  components supported by those sessions.
- The general Sessions page manages user sessions only; the platform stack
  remains on its dedicated administration page.

Requires vtafarm-api 0.18.3.

## [v0.18.1] - 2026-11-05

### Added

- Administrators can search sessions by session or VTC name, numeric session
  or user ID, owner email, or owner public ID, and filter the results by setup
  mode and status.

### Changed

- Session-list filters and pagination are preserved in the URL, and the list
  shows owner details with clearer loading, empty, and error states.
- Active upgrade status is loaded independently from session filtering so
  search and pagination do not repeatedly fetch upgrade history.

Requires vtafarm-api 0.18.1.

## [v0.18.0] - 2026-11-04

### Added

- Administrators can retry activation for a claimed pooled VTA that failed
  after confirmation.

### Changed

- Pool batch details report the current inventory total, support replenishing
  an emptied batch, and return to the pool list when a batch no longer exists.
- Updated Lucide, React Router, ESLint, and React and Node.js type definitions.

Requires vtafarm-api 0.18.0.

## [v0.17.1] - 2026-10-31

### Added

- Administrators can pin the default VTA image from the Defaults page.

### Changed

- The Trust Agent creation form preselects and labels the administrator-pinned
  image, falling back to the image tagged `latest` when no valid pin exists.

Requires vtafarm-api 0.17.1.

## [v0.17.0] - 2026-10-30

### Added

- Users can sign in with a Keyring identity by scanning a QR code or opening
  Keyring on the same device, confirming the two-digit request number, and
  choosing the Farm account when one identity can access more than one.
- Account settings list claim-derived Keyring sign-in identities and allow
  users to revoke an identity and the Farm sessions created through it.

### Changed

- The home page and Get Started flow present clearer paths for creating a
  Trust Agent, setting up an account, signing in, installing Keyring, linking
  the agent, and joining the demo community.
- Frontend responses deny framing to protect sign-in and portal interactions.

Requires vtafarm-api 0.17.0.

## [v0.16.1] - 2026-10-28

### Fixed

- Failed Full Stack setup recovery includes the Trust Registry when it is
  enabled and selects an available Trust Registry image for the retry.

Requires vtafarm-api 0.16.1.

## [v0.16.0] - 2026-10-27

### Added

- Visitors can claim a pre-provisioned VTA through a guided public onboarding
  flow, open the claim in Keyring, compare the confirmation code, and continue
  to the FPDev community.
- Administrators can create public-signup pools, monitor available, reserved,
  and handed-out inventory, pause or resume public allocation, and add VTAs to
  an existing pool.

### Changed

- The public landing page now leads visitors into the VTA onboarding journey
  while keeping account sign-in available.
- Updated React, React Router, Lucide, Vite, shadcn, and TypeScript ESLint
  dependencies.

Requires vtafarm-api 0.16.0.

## [v0.15.1] - 2026-10-25

### Fixed

- Same-device Keyring actions open the registered `keyring://` app link while
  preserving the HTTPS trigger link in QR codes for camera scanning.
- Session status details and actions remain visible and usable on narrow mobile
  screens instead of overflowing the page.

Requires vtafarm-api 0.15.0.

## [v0.15.0] - 2026-10-24

### Added

- Users and administrators can optionally provision a Trust Registry when
  creating a Full Stack, or enable one later on an existing Full Stack.
- Trust Registry image selection, setup progress, failure recovery, component
  version details, and the resulting Registry DID are available in the portal.

### Changed

- Capacity and resource-default views include the optional Trust Registry
  component when planning or configuring Full Stack deployments.

Requires vtafarm-api 0.15.0.

## [v0.14.2] - 2026-10-21

### Changed

- Updated Radix UI, Lucide, Vite, ESLint, and TypeScript ESLint tooling.
- Vite configuration uses native module paths when resolving source aliases.

### Fixed

- Failed Keyring administrator requests show why the key could not be added and
  prompt users to generate a new QR code before trying again.

Requires vtafarm-api 0.14.2.

## [v0.14.1] - 2026-10-17

### Added

- Users and administrators can recover sessions that fail during component
  deployment by selecting image versions and continuing setup without deleting
  persistent data or repeating completed setup jobs.

### Changed

- Version-change previews show current and target images and distinguish
  upgrades, downgrades, and other image changes.

### Fixed

- VTA pool, load-testing, and session-upgrade image pickers consistently show
  labeled image metadata in viewport-aware dropdowns.
- Failed creation screens direct users to the agent detail page to recover the
  agent when possible or delete it when necessary.

Requires vtafarm-api 0.14.1.

## [v0.14.0] - 2026-10-15

### Added

- Administrators can create and monitor batches of pre-provisioned VTAs, hand
  them out through QR-based claim stations, retry failed preparation, and clean
  up unused inventory.
- Container image selectors identify `latest`, `nightly`, and `main` builds and
  show each image's build date.

### Fixed

- Image selector dropdowns remain usable with long image tags and limited
  viewport space.

Requires vtafarm-api 0.14.0.

## [v0.13.0] - 2026-10-13

### Added

- Keyring connections use VTI trigger links that can be opened directly on the
  same device or scanned as a QR code.
- Claiming a VTA now requires comparing a short code and explicitly confirming
  or rejecting the Keyring before initial provisioning or adding another
  administrator.

### Changed

- Removed VTA Browser Plugin account sign-in and linked-identity management;
  account authentication continues to use passkeys.
- Updated React, SimpleWebAuthn, Tailwind CSS, shadcn, and TypeScript tooling.

Requires vtafarm-api 0.13.0.

## [v0.12.3] - 2026-10-09

### Added

- The user login page carries a demo-site notice, warning that the site may be
  torn down or stop accepting new agents, and links to the `vtafarm-k8s`
  deployment code for running your own instance.
- Image pickers advise staying with the default `latest` image unless told
  otherwise.

### Changed

- The portal talks about **Trust Agents** and **Verifiable Trust Communities**
  rather than raw `vta_only` / `full_stack` identifiers: agent lists, mode
  badges, setup phases, and the create flow all use the member-facing names.
- Agent creation presents **Personal Trust Agent** and **Verifiable Trust
  Community (VTC)** as the two options, and names the connection choice after
  the messaging service it points at.
- Agent and community name fields start empty with example placeholders, and
  creation reports a clear error when either is left blank.
- Wallet sign-in is now the **VTA Browser Plugin**, with a link to the plugin
  repository when it isn't enabled for the site.
- The user and admin login asides lead with creating and managing your Trust
  Agent or Verifiable Trust Community, replacing the earlier tagline and
  feature strips.
- **Domains** appears in the sidebar only for accounts with Fullstack Access,
  since custom domains apply to VTCs.

Requires vtafarm-api 0.12.1.

## [v0.12.2] - 2026-10-05

### Changed

- The public site and portal now use the VTA Farm red accent palette across
  light and dark themes, including the favicon and interface highlights.
- The landing page promotes **Create account** as the primary action and uses
  the clearer **Login** label for returning users.

Requires vtafarm-api 0.12.1.

## [v0.12.1] - 2026-10-05

### Added

- Keyring download dialogs display scannable QR codes for iOS TestFlight and
  Google Play.
- PNM downloads support macOS and show platform-specific terminal instructions
  in dialogs, with a button to copy the commands.

### Changed

- Linux PNM downloads use the latest release link, and setup instructions run
  the downloaded executable with `./pnm setup`.

Requires vtafarm-api 0.12.1.

## [v0.12.0] - 2026-10-05

### Added

- Agent lists show VTA usage and account limits; creation dialogs explain how
  to free a slot when the two-VTA limit is reached.

### Changed

- Admin user controls now label **Beta Access** as **Fullstack Access**, granting
  unlimited VTAs and Full Stack creation. Only users with access see Mode
  selection.

Requires vtafarm-api 0.12.0.

## [v0.11.3] - 2026-10-04

### Changed

- Setup and running-agent pages now share the same Keyring and PNM connection
  controls, progress presentation, and responsive detail navigation.
- Agent lists use mobile-friendly cards, while settings, domain guidance, and
  version-loading states use simpler responsive layouts.

### Fixed

- Expired Keyring requests no longer restore a stale QR code after refreshing;
  users are prompted to generate a new code instead.
- Setup phases and completion actions remain consistent between creation and
  in-progress detail pages.

Requires vtafarm-api 0.11.1.

## [v0.11.2] - 2026-10-04

### Added

- Running agent pages organize day-to-day controls into **Overview**,
  **Connections**, **Credentials**, and **Settings** tabs, with a larger live
  console and focused detail panels.
- The Admin Platform Stack page now mirrors the agent detail experience with a
  live VTA console, administrator management, credentials, version controls,
  configuration exports, and a guarded danger zone.

### Changed

- **Connect with Keyring** is the recommended default connection method, while
  local setup is consistently labeled **Connect with PNM**.
- Expired Keyring QR codes clearly show their expired state, replacement
  action, and countdown immediately below an active code.
- Completed setup progress is hidden once an agent is running, and settings,
  credentials, consoles, and configuration details use simpler responsive
  layouts.

### Fixed

- ACL refresh feedback now appears beside the connected-device list instead of
  at the bottom of the connection form.
- Creation and provisioning pages remove duplicate status labels and
  nonessential setup output after the stack is online.

Requires vtafarm-api 0.11.0.

## [v0.11.1] - 2026-09-30

### Fixed

- Running agent pages no longer repeat the initial **Connect to your VTA**
  card above the separate controls for connecting another device.
- Agent creation remains on **Deploy VTA** until the API confirms the VTA is
  ready, preventing a premature running state and **Open agent** action.

Requires vtafarm-api 0.11.0.

## [v0.11.0] - 2026-09-30

### Added

- Initial setup and running VTA pages can connect administrators through local
  PNM setup, a manual mobile QR flow, or Automatic Mobile Connection.
- Automatic Mobile Connection displays a generated QR code, restores active
  requests, reports connection progress, and supports expired-code replacement.

### Changed

- The shared connection interface keeps pending mobile requests available when
  switching methods and removes the setup form after connection succeeds.

Requires vtafarm-api 0.11.0.

## [v0.10.0] - 2026-09-30

### Added

- Admin Resource Defaults page for editing component memory requests and
  limits, restoring factory defaults, and viewing full-stack totals.
- Success and information alerts for saved and restored defaults.

### Changed

- Memory resource controls support values from 16Mi to 1Gi and validate that
  requests do not exceed limits, including when editing existing sessions.

Requires vtafarm-api 0.10.0.

## [v0.9.3] - 2026-09-29

### Changed

- DID Hosting enrollment requires a claim code and no longer presents
  link-only invitations from older images.

Requires vtafarm-api 0.9.4.

## [v0.9.2] - 2026-09-29

### Added

- DID Hosting enrollment prompts display and copy the claim code required by
  current daemon images before opening the single-use enrollment link.

Requires vtafarm-api 0.9.2.

## [v0.9.1] - 2026-09-29

### Fixed

- Upgrade status views continue tracking failed upgrades through automatic
  rollback and clearly report whether the previous version was restored.
- Admin session resource settings and their actions use separate, left-aligned
  table columns.

Requires vtafarm-api 0.9.1.

## [v0.9.0] - 2026-09-27

### Added

- Admins can inspect per-component memory requests and limits, distinguish
  platform defaults from customized sessions, and safely apply changes to one
  or more running sessions.

### Fixed

- Full-stack and VTA-only progress indicators mark the stage where setup
  actually failed instead of always marking the final step.

Requires vtafarm-api 0.9.0.

## [v0.8.0] - 2026-09-27

### Added

- VTA-only creation can connect to an in-farm or external DID host and choose
  its mediator independently by entering the two DIDs. The destination is
  inspected and identified before the agent is created.
- For external DID hosting, the setup flow provides the generated `did.jsonl`,
  publication guidance and a validation step before provisioning continues.

### Removed

- Full Stack share-code controls and the share-code connection form. Custom
  connections now use DID-hosting and mediator DIDs directly.

Requires vtafarm-api 0.8.0.

## [v0.7.1] - 2026-09-25

### Fixed

- Upgrade dialogs show each VTA session name once in preview and progress rows.

Requires vtafarm-api 0.7.1.

## [v0.7.0] - 2026-09-23

### Added

- Users can edit the TOML configuration of each component in a running agent;
  admins can do the same for the platform stack. The editor checks TOML syntax
  before applying changes and shows the result of the component readiness check.

### Fixed

- Dialogs remain scrollable when their content exceeds the viewport.

Requires vtafarm-api 0.7.0.

## [v0.6.1] - 2026-09-21

### Changed

- User and admin interfaces now label **Live ACL** as **ACL**.
- ACL lists now show only Super Admin entries returned by the API.

Requires vtafarm-api 0.6.1.

## [v0.6.0] - 2026-09-21

### Added

- Users can link additional PNM administrators to a running agent from its
  detail page, inspect the cached VTA ACL and refresh it from the live VTA.
- Admins can inspect and refresh the platform stack's live VTA ACL from the
  Administrators card.

Requires vtafarm-api 0.6.0.

## [v0.5.0] - 2026-09-18

### Added

- Users and admins can link and unlink VTA Wallet identities from their Settings
  or Security page, then use a linked identity to sign in alongside their
  existing passkeys.
- Apache-2.0 licensing, contribution guidelines and a DCO check for pull
  requests.

### Changed

- Load tests now generate an ephemeral Admin DID for each run, so starting a
  test no longer requires entering one manually.

Requires vtafarm-api 0.5.0.

## [v0.4.0] - 2026-08-31

### Added

- Admin: a **Load testing** section for provisioning batches of 1–50 VTA-only
  sessions from a selected image. Run names are generated automatically and one
  Admin DID is applied to the batch.
- Each run has a dedicated detail page showing VTA names, session IDs,
  provisioning state, endpoints and errors, plus a live readiness check and
  one-action cleanup.

### Changed

- Load-test runs are listed in a compact table, and deleted runs disappear after
  cleanup. The Admin DID is kept only in the current form and cleared after
  submission.

Requires vtafarm-api 0.4.0.

## [v0.3.0] - 2026-08-20

### Added

- Portal: a **Configs & logs** card on the agent page, directly above the Danger
  Zone. Downloads the agent's rendered configs, or its running logs, as a zip —
  all four components for a full stack, the VTA alone for a VTA-only agent.
- Admin: an **Export** column on the sessions table, offering the same two
  downloads for any user's session.

Both are offered only while a session is running, since both read its live
containers. Requires vtafarm-api 0.3.0.

## [v0.2.0] - 2026-08-19

### Breaking

- `imagePullSecrets` removed. The images are public, so nothing needs a pull
  secret; a values file still setting it is ignored from this version on.

### Removed

- `scripts/deploy.sh`, whose only caller was the deleted workflow.

## [v0.1.0] - 2026-08-19

First published release. Image and chart on GHCR.
