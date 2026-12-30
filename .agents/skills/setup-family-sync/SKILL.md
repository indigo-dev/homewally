---
name: setup-family-sync
description: Guides setup, read-only inspection, versioned rules upgrade, tombstone epoch compaction, admin recovery, and controlled teardown for a family's own HomeWally Firebase backend without ever exposing credentials, tokens, or service-account files.
---

# HomeWally · Setup & Operate Family Sync Backend

Use this skill whenever a user asks to set up, inspect, upgrade, compact tombstones, recover lost admin access, or tear down their own Firebase backend for HomeWally Family Sync.

## Hard Security Boundaries (Never Violate)

1. **Never ask for, accept, store, log, or paste secrets:** No OAuth tokens, refresh tokens, `serviceAccountKey.json`, or Firebase private keys in chat, QR codes, Git, backups, or CLI arguments. Authentication always stays inside the user's local `firebase login` CLI session.
2. **Never use a shared or existing production project:** Always require a dedicated, empty Firebase project in the free **Spark** plan (`billingEnabled: false`, empty `billingAccountName`). Never touch the former HomeWally privacy hosting project (`homewally-privacy`), AI Studio project, Cloudflare Worker, or Android signing keys.
3. **Never overwrite unknown rules or foreign data:** If inspection reports `rules`, `foreign`, `billing`, `database`, or `non-anonymous-auth`, **stop immediately** and explain the finding.
4. **Always inspect/preview before any write:** Run `--cloud-plan` or `--dry-run` first, review planned steps with the user, and require explicit interactive confirmation (`APPLY`, `UPGRADE`, `COMPACT`, `ADMIN`+`RECOVER`, `TEARDOWN <projectId>`).
5. **Never delete the Google Cloud / Firebase project automatically:** Teardown only locks rules, removes known HomeWally documents/subcollections, and deletes verified anonymous Auth accounts.

## Workflows

### 1. New Empty Project → Two Coupled Devices

1. Verify prerequisites: Node.js ≥ 22, `npm ci --prefix backends/firebase --ignore-scripts`, and `backends/firebase/node_modules/.bin/firebase login`.
2. Ask the user for their dedicated Spark project's **Project ID** and numeric **Project Number** (from Firebase Console → Project Settings → General). Confirm region `europe-west3`.
3. Run read-only preview:
   ```powershell
   npm.cmd run backend:setup -- --cloud-plan --project PROJECT_ID --number PROJECT_NUMBER --region europe-west3
   ```
4. Review planned steps, Spark free-tier quotas (50k reads / 20k writes / 20k deletes per day, no automatic billing upgrade), and privacy limits (no E2EE, project owner can read shared shopping items).
5. Execute verified setup (resumable if interrupted):
   ```powershell
   npm.cmd run backend:setup -- --cloud-apply --project PROJECT_ID --number PROJECT_NUMBER --region europe-west3 --config-out homewally-web-config.json
   ```
   - If the CLI reports `manual-step-required` for Authentication on Spark, instruct the user to open **Firebase Console → Authentication → Get started → Enable Anonymous** (keep auto-delete OFF), then re-run `--cloud-apply` with `--app-id <APP_ID>`.
   - Verify that the anonymous access-denial test (`PERMISSION_DENIED` on read and self-approval) passed before approving any device.
6. Approve the first Admin device:
   - User loads `homewally-web-config.json` in HomeWally (**Settings → Device & Data → Family sync → Set up the first device**), verifies Project ID, taps **Enroll device & create ID**, and copies the Device ID.
   - Run:
     ```powershell
     npm.cmd run backend:setup -- --cloud-admin --project PROJECT_ID --number PROJECT_NUMBER --app-id APP_ID --region europe-west3
     ```
   - User confirms `ADMIN`, then taps **Check approval** in HomeWally and confirms the first-sync preview (defaults to sharing nothing).
   - Remind user to delete `homewally-web-config.json` after setup (never commit it).
7. Pair the second device via QR (camera or PNG), compare all 10 verification characters on both devices, select role (**Read only** default, or **Edit**), approve on admin, confirm on guest.

### 2. Recover Lost Admin Rights

1. On the replacement device, load the 3-field web config JSON in HomeWally (**Set up the first device**), tap **Set up device**, and copy the new Device ID.
2. Run:
   ```powershell
   npm.cmd run backend:setup -- --cloud-recover --project PROJECT_ID --number PROJECT_NUMBER --app-id APP_ID --region europe-west3
   ```
3. The CLI reads and displays `config/family.adminUid`. Verify the old ID matches, enter the new Device ID, confirm `ADMIN` and `RECOVER`.
4. Confirm that the old admin is revoked atomically (invalidating old invites), shared data and other devices remain intact, and the new device shows **Administrator** after **Check approval**.

### 3. Upgrade Versioned Rules

1. Preview first:
   ```powershell
   npm.cmd run backend:setup -- --cloud-upgrade --dry-run --project PROJECT_ID --number PROJECT_NUMBER --app-id APP_ID --region europe-west3
   ```
2. Only proceeds if active rules match a reviewed previous HomeWally ruleset hash. Custom/unknown rules always block.
3. Apply without `--dry-run` and confirm with `UPGRADE`. Access-denial test runs automatically afterward.

### 4. Clean Up Old Tombstones (Epoch Compaction)

1. Ask the family to sync active devices first so pending offline edits are committed.
2. Preview active items vs. tombstones:
   ```powershell
   npm.cmd run backend:setup -- --cloud-compact --dry-run --project PROJECT_ID --number PROJECT_NUMBER --app-id APP_ID --region europe-west3
   ```
   - If `upgrade-required` is reported, run `--cloud-upgrade` first so rules enforce dynamic `epochs/{ep}`.
3. Run without `--dry-run` and confirm with `COMPACT`.
4. On connected devices, tap **Reconnect to new epoch** in **Settings → Device & Data → Family sync**.

### 5. Controlled Teardown

1. Preview exact scope:
   ```powershell
   npm.cmd run backend:setup -- --cloud-teardown --dry-run --project PROJECT_ID --number PROJECT_NUMBER --app-id APP_ID --region europe-west3
   ```
2. Verify no foreign collections or non-anonymous Auth accounts exist.
3. Run without `--dry-run` and confirm with `TEARDOWN PROJECT_ID`. Order: (1) deploy deny-all rules, (2) delete known HomeWally documents & subcollections, (3) delete anonymous Auth accounts. The project itself stays intact for manual deletion if desired.

## Reference Documentation

- End-user & operator guide: [docs/BACKENDS.md](../../../docs/BACKENDS.md)
- Backend architecture & security invariants: [specs/backend.md](../../../specs/backend.md)
- Sync protocol & conflict rules: [specs/family-sync.md](../../../specs/family-sync.md)
