---
name: create-backend
description: Architecture guide and mandatory contract tests for building additional reviewed HomeWally Family Sync backend adapters. Never allows installing untrusted backend code via QR codes or Wapps.
---

# HomeWally · Create a Reviewed Family Sync Backend Adapter

Use this skill when designing, implementing, or reviewing an alternative backend adapter for HomeWally Family Sync (beyond the reference Firebase adapter in `backends/firebase/`).

## Non-Negotiable Architecture & Security Rules

1. **No dynamic or untrusted backend code:** Backend adapters must be reviewed, versioned, and bundled/built directly in the repository. **Never** load or execute backend adapter code from QR codes, remote URLs, or `.wapp` packages.
2. **Local-first & zero-network default:** Without explicit user opt-in and pairing, HomeWally starts and runs completely locally with zero backend SDK initialization and zero network calls. The public demo (`publicDemo`) must remain permanently excluded.
3. **Device identity separated from family member avatars:** Selecting a parent avatar in the UI never grants backend permissions. Authorization is strictly per authenticated device installation (`reader`, `editor`, `admin`) enforced on the server.
4. **No backend objects in React components:** Keep all backend SDK types inside the adapter module. The UI communicates solely through the typed domain state and action interface (`src/lib/familyShopping.ts`, `src/lib/familyPilot.ts`).
5. **No Last-Write-Wins on whole lists:** Concurrent edits must be reconciled per item with monotonic revisions, item generations, and an atomic per-device sequence cursor (`seq`, `actionId`, `itemId`, `revision`) to prevent lost updates and duplicate applications after dropped acknowledgements.
6. **Transparent privacy & cost disclosure:** Before first enrollment or join, explain recipient, data scope, encryption status, local copy retention, and quota/cost expectations in all supported app languages (`de`, `en`).
7. **Secrets stay out of app data:** Never store admin credentials, OAuth tokens, or service-account keys in `localStorage` backups, QR codes, URLs, logs, or exported JSON files.

## Required Adapter Contract

Every backend adapter must implement the domain contract defined in [specs/family-sync.md](../../../specs/family-sync.md):

| Operation | Contract |
|---|---|
| `connect(config)` | Initialize only after explicit user consent and strict config allowlist validation. Returns verified target identity and authenticated device ID; reads no household data yet. |
| `watchMembership(session)` | Streams server-confirmed role (`reader` / `editor` / `admin`), active status, revocation, and epoch/version changes. Never start data subscriptions before active membership is confirmed. |
| `watchShopping(session, epoch)` | Delivers confirmed server snapshot and incremental updates including tombstones (`state: 'removed'`). Ignore unconfirmed local cache events. Returns an idempotent `unsubscribe()` function. |
| `applyShopping(session, action)` | Executes one atomic server transaction checking cursor sequence (`seq`), duplicate `actionId`, item `generation`, and `revision`. Returns typed outcome (`confirmed`, `duplicate`, `conflict`, `sequence-conflict`, `satisfied`) or typed transient/auth error. |
| `leave(session)` | Allows non-admin devices to self-revoke online; returns `owner-recovery` for sole admins and `admin-required` when offline or unconfirmed. |
| `disconnect(session)` | Stops subscriptions and flushes/halts sender loops cleanly. Idempotent. |

## Required Lifecycle & Operations Tooling

Any new backend under `backends/<provider>/` must also provide reviewed operational tooling matching the Firebase reference (`backends/firebase/`):

1. **Read-only preflight / inventory check** before any mutation (refuse unknown schemas, foreign data, or unexpected rules/permissions).
2. **Resumable, versioned setup** with pinned templates/checksums and an automated **unpaired access-denial verification** before approving the first admin.
3. **Explicit QR/file pairing** with ≥ 128-bit single-use expiring invitation IDs, two-sided verification code comparison, and default `reader` role.
4. **Atomic admin recovery** controlled by the backend owner (revokes old admin, invalidates old invites, preserves family data).
5. **Versioned upgrades** (refuse unknown/custom server configurations).
6. **Controlled tombstone compaction** via epoch advancement that immediately locks writes to old epochs.
7. **Controlled teardown** that locks access first, removes only known HomeWally resources, and never deletes the user's cloud account/project automatically.

## Mandatory Contract Tests

Before any new backend adapter can be enabled, it must pass all equivalent tests to the Firebase reference suite:

- **Journal & offline order:** `scripts/family-journal.test.mjs` (ordered retries, dropped ack deduplication, per-item conflict parking, multi-tab lease fencing, quota errors, epoch isolation).
- **Restart & transient failures:** `scripts/family-restart.test.mjs` (exponential backoff with jitter, quota pause, binding/epoch change fencing, revocation cleanup).
- **Backup & exit isolation:** `scripts/family-backup.test.mjs` and `src/lib/backup.test.ts` (private backup stays separate; family export contains confirmed items only; local reset never triggers remote deletes).
- **Invitation & config validation:** `scripts/family-invitation.test.mjs` (strict schema allowlist, reject URLs/extra keys/foreign targets).
- **App integration:** `src/lib/shoppingActions.test.ts` and `src/lib/familyHost.test.ts` (read-only lock across UI/widget/voice/Wapps, demo exclusion).
- **Lifecycle & security rules:** Equivalent of `scripts/cloud-ops.test.mjs`, `scripts/cloud-inventory.test.mjs`, `backends/firebase/pilot.test.mjs`, and `backends/firebase/setup.test.mjs` (verify `permission-denied` for unpaired devices, readers, stale revisions, self-elevation, and old epochs).
- **Full repository gate:** `npm run check` (`typecheck`, `lint`, `format:check`, `test`) and `npm run build` / `npm run build:native`.

## Reference Files

- Adapter reference implementation: `backends/firebase/pilot.mjs`, `backends/firebase/journal.mjs`, `backends/firebase/restart.mjs`, `backends/firebase/browser.mjs`
- Cloud lifecycle reference: `backends/firebase/cloud-ops.mjs`, `backends/firebase/cloud-inventory.mjs`, `backends/firebase/cloud-rest.mjs`
- Specifications: [specs/backend.md](../../../specs/backend.md), [specs/family-sync.md](../../../specs/family-sync.md), [specs/multiplatform.md](../../../specs/multiplatform.md)
