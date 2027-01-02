import { useSettingsDraft } from './drafts';
import { useEffect, useState } from 'react';
import { GlyphIcon, Icon } from '../components/Icon';
import { PersonPicker } from '../components/PersonPicker';
import { t } from '../i18n';
import { exportBackup } from '../lib/backup';
import { hasLocalSyncedData } from '../lib/familyDomainBridge';
import type { ExtendedSyncDomain } from '../lib/familyDomains';
import { cloudPilot, guestPilot, pilot, regularFamily, usePilot, type DomainVersion } from '../lib/familyPilot';
import { BUILTIN } from '../lib/shopping';
import { ownCalendarNames } from '../lib/sharedCalendarStore';
import { useStore } from '../store';
import { Group, Row, Switch } from './controls';
import { needsNewRules, overallSyncStatus, resolveSyncFlow, syncStatusTone, type StepperKind } from './familyConnectionFlow';
import { InvitationCamera } from './InvitationCamera';
import './familyConnection.css';

const itemLabel = (id: string) => BUILTIN.find((i) => i.id === id)?.name;

const areaLabel = (domain: ExtendedSyncDomain) =>
  domain === 'members' || domain === 'localEvents' || domain === 'sharedCalendars'
    ? t(`familyPilot.areas.${domain}`)
    : t(`titles.${domain === 'school' ? 'timetable' : domain}`);

const versionLabel = (version: DomainVersion) =>
  version.removed ? t('familyPilot.versionRemoved') : (version.label ?? t('familyPilot.versionHidden'));

function StepperBar({ kind, current }: { kind: Exclude<StepperKind, null>; current: number }) {
  const labels =
    kind === 'guest'
      ? [t('familyPilot.steps.scan'), t('familyPilot.steps.verify'), t('familyPilot.steps.sync')]
      : kind === 'owner'
        ? [t('familyPilot.steps.project'), t('familyPilot.steps.approve'), t('familyPilot.steps.sync')]
        : [t('familyPilot.steps.showQr'), t('familyPilot.steps.confirmGuest')];

  return (
    <ol className="fs-stepper" aria-label={t('familyPilot.stepsLabel')}>
      {labels.map((label, idx) => {
        const num = idx + 1;
        const done = num < current;
        const active = num === current;
        return (
          <li key={label} className={`fs-step ${done ? 'done' : active ? 'active' : ''}`} aria-current={active ? 'step' : undefined}>
            <span className="fs-step-dot" aria-hidden>
              {done ? '✓' : num}
            </span>
            <span className="fs-step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function PrivacySummary({ expandedByDefault = false }: { expandedByDefault?: boolean }) {
  return (
    <div className="fs-privacy-card">
      <ul className="fs-bullets">
        <li>{t('familyPilot.privacyShort')}</li>
        <li>{t('familyPilot.costShort')}</li>
      </ul>
      <details className="fs-inline-details" open={expandedByDefault}>
        <summary>{t('familyPilot.privacyMore')}</summary>
        <p className="muted">{t('familyPilot.privacyNote')}</p>
        <p className="muted">{t('familyPilot.costNote')}</p>
      </details>
    </div>
  );
}

/** Shown before a device connects and before the admin lets one in. There are no rights per area (specs/product.md). */
function SharingNote() {
  return (
    <div className="fs-callout" data-pilot="sharing">
      <strong>{t('familyPilot.sharingTitle')}</strong>
      <p>{t('familyPilot.sharingBody')}</p>
    </div>
  );
}

export function FamilyConnection() {
  const s = usePilot();
  const { config, members, deviceMemberId, setDeviceMember } = useStore();
  const [confirmId, setConfirmId] = useState('');
  /** the open question is about the role instead of the access */
  const [confirmRole, setConfirmRole] = useState(false);
  const [removeCalendars, setRemoveCalendars] = useState(false);
  const [rescan, setRescan] = useState(false);
  const [camera, setCamera] = useState(false);
  const [project, setProject, clearProject] = useSettingsDraft('family.project');
  useEffect(() => {
    if (s.project && project) clearProject();
  }, [s.project, project, clearProject]);
  const [copiedUid, setCopiedUid] = useState(false);
  const [exportedBeforeJoin, setExportedBeforeJoin] = useState(false);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [role, setRole] = useState('reader');

  const areaIssues = s.domainSync?.issues.filter((issue) => !needsNewRules(issue)) ?? [];
  const sharedNames = s.exit ? ownCalendarNames() : [];
  const status = overallSyncStatus(s.status === 'binding-changed' || s.status === 'sequence-conflict' ? 'blocked' : s.status, s.domainSync);
  const pendingCount = (s.pending ?? 0) + (s.domainSync?.pending ?? 0);
  const tone = syncStatusTone(status, pendingCount, Boolean(s.saving));
  const flow = resolveSyncFlow(s, { camera, guestPilot, regularFamily });

  const copyUid = (uid: string) => {
    void navigator.clipboard?.writeText(uid).then(() => {
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 1800);
    });
  };

  const runAction = (
    action: Exclude<Parameters<typeof pilot>[0], 'boot' | 'changeRole' | 'reset' | 'cancel' | 'request' | 'restore'>,
    arg?: unknown,
  ) => {
    if (action === 'preview') setChoices({});
    if (action === 'join' || action === 'dropScan') setRescan(false);
    if (action === 'invite') setRole('reader');
    void pilot(action, arg);
  };

  const actionBtn = (
    action: Exclude<Parameters<typeof pilot>[0], 'boot' | 'changeRole' | 'reset' | 'cancel' | 'request' | 'restore'>,
    opts?: { arg?: unknown; variant?: 'primary' | 'default' | 'ghost' | 'danger'; labelKey?: Parameters<typeof t>[0] },
  ) => {
    const variant = opts?.variant ?? 'default';
    const cls = variant === 'primary' ? 'btn primary' : variant === 'ghost' ? 'btn ghost' : variant === 'danger' ? 'btn danger' : 'btn';
    const textKey: Parameters<typeof t>[0] =
      opts?.labelKey ??
      (guestPilot && s.code && action === 'check' ? 'familyPilot.acceptGuest' : (`familyPilot.${action}` as Parameters<typeof t>[0]));
    return (
      <button type="button" className={cls} data-pilot={action} onClick={() => runAction(action, opts?.arg)}>
        {t(textKey)}
      </button>
    );
  };

  const fileBtn = (
    action: 'request' | 'restore' | 'scan' | 'configure',
    variant: 'primary' | 'default' | 'ghost' = 'default',
    labelKey?: Parameters<typeof t>[0],
  ) => {
    const cls = variant === 'primary' ? 'btn primary fs-file-btn' : variant === 'ghost' ? 'btn ghost fs-file-btn' : 'btn fs-file-btn';
    const textKey: Parameters<typeof t>[0] = labelKey ?? (`familyPilot.${action}` as Parameters<typeof t>[0]);
    return (
      <label className={cls}>
        <span>{t(textKey)}</span>
        <input
          type="file"
          className="fs-sr-file"
          data-pilot={action}
          accept={action !== 'restore' && action !== 'configure' ? 'image/png' : 'application/json'}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pilot(action, f);
          }}
        />
      </label>
    );
  };

  const uidDisplay = (uid: string) => (
    <div className="fs-id-row">
      <code>{uid}</code>
      <button type="button" className="btn small" onClick={() => copyUid(uid)}>
        {t(copiedUid ? 'familyPilot.copiedId' : 'familyPilot.copyId')}
      </button>
    </div>
  );

  const itemList = (list: { label?: string; itemId: string; qty: number }[]) =>
    list.length ? (
      <div className="fs-simple-list">
        {list.map((r) => (
          <div key={r.itemId} className="fs-simple-row">
            <span>{r.label ?? itemLabel(r.itemId)}</span>
            <strong>× {r.qty}</strong>
          </div>
        ))}
      </div>
    ) : (
      <p className="muted">{t('familyPilot.empty')}</p>
    );

  const statusText =
    status === 'synced' && (pendingCount > 0 || s.saving)
      ? t('familyPilot.transferring')
      : status === 'epoch-changed'
        ? t('familyPilot.epochChangedShort')
        : t(`familyPilot.${status}`);

  return (
    <div className="family-body fs-root">
      {s.error && (
        <div className="fs-alert danger" role="alert">
          <strong>{t('familyPilot.errorTitle')}</strong>
          <p>{t('familyPilot.error')}</p>
        </div>
      )}

      <fieldset className="fs-fieldset" disabled={s.busy || s.saving}>
        {/* ── 1. FOCUSED CONFIRMATION: DISCONNECT ─────────────────────────────── */}
        {flow.view === 'disconnect' && s.exit && (
          <section className="fs-card fs-flow-card">
            <div className="fs-card-head">
              <h4>{t('familyPilot.disconnectTitle')}</h4>
              <p className="muted">{t('familyPilot.warning')}</p>
            </div>
            {pendingCount > 0 && (
              <div className="fs-callout warn">
                <p>{t('familyPilot.pending', { count: pendingCount })}</p>
              </div>
            )}
            {['admin-required', 'owner-recovery'].includes(s.exit.remote) && (
              <div className="fs-callout warn">
                <p>{t('familyPilot.remaining')}</p>
              </div>
            )}
            {s.calendarsLeft ? (
              <div className="fs-callout warn" role="alert">
                <p>{t('familyPilot.calendarsLeft')}</p>
              </div>
            ) : (
              sharedNames.length > 0 && (
                <div className="fs-callout warn">
                  <p>{t('familyPilot.calendarsLeaving', { names: sharedNames.join(', ') })}</p>
                </div>
              )
            )}
            <div className="fs-actions">
              {actionBtn(
                'disconnect',
                s.calendarsLeft
                  ? { variant: 'danger', arg: { force: true }, labelKey: 'familyPilot.disconnectAnyway' }
                  : { variant: 'danger' },
              )}
              <button type="button" className="btn ghost" onClick={() => void pilot('cancel')}>
                {t('common.cancel')}
              </button>
            </div>
          </section>
        )}

        {/* ── 2. FOCUSED CONFIRMATION: RESTORE SEPARATE COPY ──────────────────── */}
        {flow.view === 'restore' && s.restore && (
          <section className="fs-card fs-flow-card">
            <div className="fs-card-head">
              <h4>{t('familyPilot.restoreTitle')}</h4>
              <p className="muted">{t('familyPilot.copy')}</p>
            </div>
            {itemList(s.restore)}
            <div className="fs-actions">
              {actionBtn('acceptCopy', { variant: 'primary' })}
              <button type="button" className="btn ghost" onClick={() => void pilot('cancel')}>
                {t('common.cancel')}
              </button>
            </div>
          </section>
        )}

        {/* ── 3. STEP 3: FIRST-SYNC PREVIEW ───────────────────────────────────── */}
        {flow.view === 'firstSync' && s.preview && (
          <section className="fs-card fs-flow-card">
            {flow.stepper && <StepperBar kind={flow.stepper} current={flow.step} />}
            <div className="fs-card-head">
              <h4>{t('familyPilot.firstSyncTitle')}</h4>
              <p className="muted">{t('familyPilot.hint')}</p>
            </div>
            {s.preview.lines.length === 0 ? (
              <div className="fs-callout ok">
                <p>{t('familyPilot.firstSyncClean')}</p>
              </div>
            ) : (
              <div className="fs-merge-list">
                {s.preview.lines.map((l) => (
                  <label key={l.itemId} className="fs-merge-row">
                    <span className="fs-merge-name">{l.label ?? itemLabel(l.itemId)}</span>
                    <select
                      disabled={!s.preview?.canWrite || !l.personal}
                      value={choices[l.itemId] ?? ''}
                      onChange={(e) => setChoices({ ...choices, [l.itemId]: e.target.value })}
                    >
                      <option value="">{t('familyPilot.keep', { qty: l.family })}</option>
                      {!!l.personal && <option value="personal">{t('familyPilot.personal', { qty: l.personal })}</option>}
                      {!!l.personal && !!l.family && l.personal + l.family <= 99 && (
                        <option value="sum">{t('familyPilot.sum', { qty: l.personal + l.family })}</option>
                      )}
                    </select>
                  </label>
                ))}
              </div>
            )}
            <p className="fs-meta-note">{t('familyPilot.privateOnly', { count: s.preview.privateOnly })}</p>
            <div className="fs-actions">
              {actionBtn('confirm', {
                variant: 'primary',
                arg: Object.entries(choices)
                  .filter(([, mode]) => mode)
                  .map(([itemId, mode]) => ({ itemId, mode })),
              })}
              <button type="button" className="btn ghost" onClick={() => void pilot('cancel')}>
                {t('common.cancel')}
              </button>
            </div>
          </section>
        )}

        {/* ── 4. STEP 1 (GUEST): CAMERA SCANNER ───────────────────────────────── */}
        {flow.view === 'camera' && (
          <section className="fs-card fs-flow-card">
            <StepperBar kind="guest" current={1} />
            <div className="fs-card-head">
              <h4>{t('familyPilot.cameraTitle')}</h4>
              <p className="muted">{t('familyPilot.guestIntro')}</p>
            </div>
            <InvitationCamera close={() => setCamera(false)} />
          </section>
        )}

        {/* ── 5. STEP 2 (GUEST): PROJECT CONSENT AFTER QR SCAN ────────────────── */}
        {flow.view === 'guestConsent' && (
          <section className="fs-card fs-flow-card">
            <StepperBar kind="guest" current={2} />
            <div className="fs-card-head">
              <h4>{t('familyPilot.confirmProjectTitle')}</h4>
              <p className="muted">{t('familyPilot.consent')}</p>
            </div>
            {s.project && (
              <div className="fs-project-badge">
                <span className="muted">{t('familyPilot.projectLabel')}</span>
                <strong>{s.project}</strong>
              </div>
            )}
            <SharingNote />
            <div className="fs-callout warn">
              <strong>{t('familyPilot.guestResetTitle')}</strong>
              <p>{t('familyPilot.guestResetBody')}</p>
              {hasLocalSyncedData() && (
                <div className="fs-actions">
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => {
                      void exportBackup(config).then((ok) => {
                        if (ok) setExportedBeforeJoin(true);
                      });
                    }}
                  >
                    {t(exportedBeforeJoin ? 'familyPilot.guestBackupSaved' : 'familyPilot.guestBackupBtn')}
                  </button>
                </div>
              )}
            </div>
            <PrivacySummary />
            <div className="fs-actions">
              {actionBtn('join', { variant: 'primary' })}
              {actionBtn('dropScan', { variant: 'ghost' })}
            </div>
          </section>
        )}

        {/* ── 6. STEP 1 (OWNER): CONFIRM LOADED WEB CONFIG ────────────────────── */}
        {flow.view === 'ownerConfirm' && (
          <section className="fs-card fs-flow-card">
            <StepperBar kind="owner" current={1} />
            <div className="fs-card-head">
              <h4>{t('familyPilot.confirmProjectTitle')}</h4>
              <p className="muted">{t('familyPilot.ownerConfirmHint')}</p>
            </div>
            {s.project && (
              <div className="fs-project-badge">
                <span className="muted">{t('familyPilot.projectLabel')}</span>
                <strong>{s.project}</strong>
              </div>
            )}
            <SharingNote />
            <PrivacySummary />
            <div className="fs-actions">
              {actionBtn('enroll', { variant: 'primary' })}
              {actionBtn('clearProject', { variant: 'ghost' })}
            </div>
          </section>
        )}

        {/* ── 7. STEP 2 (OWNER): WAIT FOR TERMINAL --cloud-admin ──────────────── */}
        {flow.view === 'ownerWait' && s.uid && (
          <section className="fs-card fs-flow-card">
            <StepperBar kind="owner" current={2} />
            <div className="fs-card-head">
              <h4>{t('familyPilot.ownerWaitTitle')}</h4>
              {s.project && <span className="fs-pill">{s.project}</span>}
            </div>
            <div className="fs-step-instructions">
              <p className="muted">{t('familyPilot.cloudOwner')}</p>
              {uidDisplay(s.uid)}
            </div>
            <div className="fs-actions">
              {actionBtn('check', { variant: 'primary' })}
              {actionBtn('exit', { variant: 'ghost', labelKey: 'common.cancel' })}
            </div>
          </section>
        )}

        {/* ── 8. STEP 2 (GUEST): COMPARE CODE & CONNECT ───────────────────────── */}
        {flow.view === 'guestWait' && s.uid && s.code && (
          <section className="fs-card fs-flow-card">
            <StepperBar kind="guest" current={2} />
            <div className="fs-card-head">
              <h4>{t('familyPilot.guestWaitTitle')}</h4>
              {s.project && <span className="fs-pill">{s.project}</span>}
            </div>
            <div className="fs-code-box">
              <p>
                <span>{t('familyPilot.compare')}</span>
                <strong data-pilot="comparison">{s.code}</strong>
              </p>
            </div>
            <ol className="fs-micro-steps">
              <li>{t('familyPilot.guestStepAdmin')}</li>
              <li>{t('familyPilot.guestStepHere')}</li>
            </ol>
            <div className="fs-actions">
              {actionBtn('check', { variant: 'primary', arg: s.code })}
              {!rescan && (
                <button type="button" className="btn ghost" onClick={() => setRescan(true)}>
                  {t('familyPilot.rescan')}
                </button>
              )}
              {actionBtn('exit', { variant: 'ghost', labelKey: 'common.cancel' })}
            </div>
            {rescan && (
              <div className="fs-rescan-bar">
                <button type="button" className="btn" data-pilot="camera" onClick={() => setCamera(true)}>
                  {t('familyPilot.camera')}
                </button>
                {fileBtn('scan', 'default')}
              </div>
            )}
          </section>
        )}

        {/* ── 9. LEGACY / EMULATOR WAIT (DEV / CLOUD PILOT) ───────────────────── */}
        {flow.view === 'legacyWait' && s.uid && (
          <section className="fs-card fs-flow-card">
            <StepperBar kind="owner" current={2} />
            <div className="fs-card-head">
              <h4>{t('familyPilot.waiting')}</h4>
              {cloudPilot && s.project && <span className="fs-pill">{t('familyPilot.verified', { project: s.project })}</span>}
            </div>
            <p className="muted">{t(cloudPilot ? 'familyPilot.cloudOwner' : 'familyPilot.owner')}</p>
            {uidDisplay(s.uid)}
            {s.code ? (
              <div className="fs-code-box">
                <p>
                  <span>{t('familyPilot.compare')}</span>
                  <strong data-pilot="comparison">{s.code}</strong>
                </p>
              </div>
            ) : (
              <div>{fileBtn('request', 'default')}</div>
            )}
            <div className="fs-actions">
              {actionBtn('check', { variant: 'primary' })}
              {actionBtn('exit', { variant: 'ghost', labelKey: 'common.cancel' })}
            </div>
          </section>
        )}

        {/* ── 10. STEP 3 READY: APPROVED, OPEN FIRST-SYNC PREVIEW ─────────────── */}
        {flow.view === 'approvedReady' && s.role && (
          <section className="fs-card fs-flow-card">
            {flow.stepper && <StepperBar kind={flow.stepper} current={3} />}
            <div className="fs-approved-banner">
              <span className="fs-check-circle" aria-hidden>
                ✓
              </span>
              <div>
                <h4>{t('familyPilot.approvedTitle')}</h4>
                <p className="muted">{t('familyPilot.approvedHint', { role: t(`familyPilot.${s.role}`) })}</p>
              </div>
            </div>
            <div className="fs-actions">
              {actionBtn('preview', { variant: 'primary' })}
              {actionBtn('exit', { variant: 'ghost' })}
            </div>
          </section>
        )}

        {/* ── 11. BLOCKED / REVOKED BEFORE JOINING ────────────────────────────── */}
        {flow.view === 'blocked' && s.uid && (
          <section className="fs-card fs-flow-card">
            <div className="fs-hero">
              <span className="fs-dot danger" aria-hidden />
              <div className="fs-hero-text">
                <strong role="status" data-status={status} data-pending={s.pending}>
                  {statusText}
                </strong>
                {s.project && <span className="muted">{s.project}</span>}
              </div>
            </div>
            {uidDisplay(s.uid)}
            <div className="fs-actions">{actionBtn('exit', { variant: 'danger' })}</div>
          </section>
        )}

        {/* ── 12. START SCREEN (NOT CONNECTED) ────────────────────────────────── */}
        {flow.view === 'start' && (
          <>
            <div className="fs-hero fs-hero-idle">
              <span className="fs-hero-icon" aria-hidden>
                <Icon name="sync" />
              </span>
              <div className="fs-hero-text">
                <strong role="status" data-status={status} data-pending={s.pending}>
                  {t('familyPilot.idle')}
                </strong>
                <span className="muted">
                  {t(
                    regularFamily
                      ? 'familyPilot.startIntro'
                      : guestPilot
                        ? 'familyPilot.guestIntro'
                        : cloudPilot
                          ? 'familyPilot.cloudIntro'
                          : 'familyPilot.intro',
                  )}
                </span>
              </div>
            </div>

            {guestPilot ? (
              <div className={`fs-choice-grid ${regularFamily ? 'two' : 'one'}`}>
                <section className="fs-choice-card featured">
                  <div className="fs-choice-icon" aria-hidden>
                    <Icon name="wappQr" />
                  </div>
                  <h4>{t('familyPilot.joinHouseholdTitle')}</h4>
                  <p className="muted">{t('familyPilot.joinHouseholdHint')}</p>
                  <div className="fs-choice-actions">
                    <button type="button" className="btn primary" data-pilot="camera" onClick={() => setCamera(true)}>
                      {t('familyPilot.camera')}
                    </button>
                    {fileBtn('scan', 'ghost')}
                  </div>
                </section>

                {regularFamily && (
                  <section className="fs-choice-card">
                    <div className="fs-choice-icon" aria-hidden>
                      <Icon name="gear" />
                    </div>
                    <h4>{t('familyPilot.first')}</h4>
                    <p className="muted">{t('familyPilot.ownerHintShort')}</p>
                    <div className="fs-choice-actions">{fileBtn('configure', 'default')}</div>
                  </section>
                )}
              </div>
            ) : (
              <section className="fs-card fs-flow-card">
                {s.remote && s.remote !== 'inactive' && <p className="muted">{t('familyPilot.remaining')}</p>}
                {cloudPilot && !s.project ? (
                  <>
                    <label className="fs-input-field">
                      <span>{t('familyPilot.project')}</span>
                      <input
                        data-pilot="project"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={30}
                        value={project}
                        onChange={(e) => setProject(e.target.value)}
                      />
                    </label>
                    <div className="fs-actions">{actionBtn('validate', { variant: 'primary', arg: project.trim() })}</div>
                  </>
                ) : (
                  <div className="fs-actions">{actionBtn('enroll', { variant: 'primary' })}</div>
                )}
              </section>
            )}

            <details className="fs-details">
              <summary>{t('familyPilot.moreInfoTitle')}</summary>
              <div className="fs-details-body">
                <p className="muted">{t('familyPilot.privacyNote')}</p>
                <p className="muted">{t('familyPilot.costNote')}</p>
                <div className="fs-inline-row">{fileBtn('restore', 'ghost')}</div>
              </div>
            </details>
          </>
        )}

        {/* ── 13. CONNECTED EVERYDAY DASHBOARD ────────────────────────────────── */}
        {flow.view === 'connected' && (
          <>
            <section className="fs-hero">
              <span className={`fs-dot ${tone}`} aria-hidden />
              <div className="fs-hero-text">
                <strong role="status" data-status={status} data-pending={s.pending}>
                  {statusText}
                </strong>
                <div className="fs-hero-pills">
                  {s.role && <span className="fs-pill accent">{t(`familyPilot.${s.role}`)}</span>}
                  {s.project && <span className="fs-pill">{s.project}</span>}
                  {s.saving && <span className="fs-pill">{t('familyPilot.saving')}</span>}
                  {pendingCount > 0 && <span className="fs-pill">{t('familyPilot.pending', { count: pendingCount })}</span>}
                </div>
              </div>
            </section>

            {/* Actionable banners — shown ONLY when user action is actually needed */}
            {status === 'epoch-changed' && (
              <section className="fs-callout warn">
                <p>{t('familyPilot.epochChanged')}</p>
                <div className="fs-actions">{actionBtn('reconnectEpoch', { variant: 'primary' })}</div>
              </section>
            )}

            {!!s.conflicts?.length && (
              <section className="fs-callout warn">
                <strong>{t('familyPilot.conflict')}</strong>
                {s.conflicts.map((c) => (
                  <div key={c.id} className="fs-conflict-row">
                    <div>
                      <strong>{c.label ?? itemLabel(c.id)}</strong>
                      <p className="muted">{t('familyPilot.diff', { local: c.local, remote: c.remote })}</p>
                    </div>
                    {actionBtn('discard', { arg: c.id })}
                  </div>
                ))}
              </section>
            )}

            {!!s.domainSync?.conflicts.length && (
              <section className="fs-callout warn" data-pilot="domainConflicts">
                <strong>{t('familyPilot.areaConflictTitle')}</strong>
                {s.domainSync.conflicts.map((c) => (
                  <div key={`${c.domain}/${c.id}`} className="fs-conflict-row">
                    <div>
                      <strong>{areaLabel(c.domain)}</strong>
                      <p className="muted">{t('familyPilot.areaDiff', { local: versionLabel(c.local), remote: versionLabel(c.remote) })}</p>
                    </div>
                    <div className="fs-actions">
                      {actionBtn('resolveDomain', {
                        arg: { domain: c.domain, id: c.id, choice: 'local' },
                        labelKey: 'familyPilot.keepMine',
                      })}
                      {actionBtn('resolveDomain', {
                        arg: { domain: c.domain, id: c.id, choice: 'family' },
                        labelKey: 'familyPilot.discard',
                      })}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {s.domainSync?.issues.some(needsNewRules) && status !== 'offline' && (
              <p className="muted" data-pilot="calendarRules">
                {t('familyPilot.calendarRules')}
              </p>
            )}

            {areaIssues.length > 0 && status !== 'offline' && (
              <section className="fs-callout warn" data-pilot="domainIssues">
                <strong>{t('familyPilot.areaIssueTitle')}</strong>
                <p className="muted">{t('familyPilot.areaIssueHint')}</p>
                {areaIssues.map((issue) => (
                  <p key={issue.domain}>
                    {areaLabel(issue.domain)} · {t(`familyPilot.areaIssues.${issue.code}`)}
                  </p>
                ))}
              </section>
            )}

            {/* Quick device-owner assignment right after joining / syncing family members */}
            {members.length > 0 && (
              <Group title={t('settings.device.ownerTitle')} note={t('settings.device.ownerHint')}>
                <div className="set-card">
                  <Row label={t('settings.device.ownerLabel')} hint={t('settings.device.ownerSubhint')}>
                    <PersonPicker
                      mode="single"
                      members={members}
                      value={deviceMemberId}
                      onChange={setDeviceMember}
                      label={t('settings.device.ownerTitle')}
                      allOption={{
                        label: (
                          <>
                            <GlyphIcon glyph="🏠" name="home" />
                            <span>{t('settings.device.ownerAll')}</span>
                          </>
                        ),
                      }}
                    />
                  </Row>
                </div>
              </Group>
            )}

            {/* Admin: Invite & Device Management */}
            {s.role === 'admin' && (
              <Group title={t('familyPilot.devicesGroup')}>
                {s.qr ? (
                  <section className="fs-card fs-flow-card">
                    <StepperBar kind="invite" current={s.approval ? 2 : 1} />
                    <div className="fs-invite-layout">
                      <div className="fs-qr-col">
                        <a className="fs-qr-frame" href={s.qr} download="homewally-invite.png">
                          <img src={s.qr} alt={t('familyPilot.qr')} />
                        </a>
                        <a className="fs-qr-link" href={s.qr} download="homewally-invite.png">
                          {t('familyPilot.qr')}
                        </a>
                      </div>
                      <div className="fs-invite-info">
                        {s.approval ? (
                          <>
                            <h4>{t('familyPilot.inviteApproveTitle')}</h4>
                            <div className="fs-code-box">
                              <p>
                                <span>{t('familyPilot.compare')}</span>
                                <strong data-pilot="comparison">{s.approval}</strong>
                              </p>
                            </div>
                            <label className="fs-input-field">
                              <span>{t('familyPilot.roleLabel')}</span>
                              <select aria-label={t('familyPilot.approve')} value={role} onChange={(e) => setRole(e.target.value)}>
                                <option value="reader">{t('familyPilot.reader')}</option>
                                <option value="editor">{t('familyPilot.editor')}</option>
                              </select>
                            </label>
                            <SharingNote />
                            <div className="fs-actions">
                              {actionBtn('approve', { variant: 'primary', arg: { role, code: s.approval } })}
                              {actionBtn('cancelInvite', { variant: 'ghost' })}
                            </div>
                          </>
                        ) : (
                          <>
                            <h4>{t('familyPilot.inviteScanTitle')}</h4>
                            <p className="muted">{t('familyPilot.share')}</p>
                            <p className="muted">{t('familyPilot.inviteNextHint')}</p>
                            <div className="fs-actions">
                              {actionBtn('inspect', { variant: 'primary' })}
                              {actionBtn('cancelInvite', { variant: 'ghost' })}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </section>
                ) : (
                  <div className="set-card">
                    <Row label={t('familyPilot.inviteRowTitle')} hint={t('familyPilot.inviteRowHint')}>
                      {actionBtn('invite', { variant: 'primary' })}
                    </Row>
                    <Row label={t('familyPilot.devicesRowTitle')} hint={t('familyPilot.devicesRowHint')}>
                      {s.devices ? actionBtn('hideDevices', { variant: 'ghost' }) : actionBtn('devices')}
                    </Row>
                    {s.devices && (
                      <div className="fs-device-list">
                        {s.devices.length === 0 ? (
                          <p className="muted">{t('familyPilot.noDevices')}</p>
                        ) : (
                          s.devices.map((d) => (
                            <section key={d.uid} className="fs-device-item">
                              <div className="fs-device-meta">
                                <code>{d.uid}</code>
                                <span className="fs-pill">{t(`familyPilot.${d.role}`)}</span>
                              </div>
                              {confirmId === d.uid ? (
                                <div className="fs-device-confirm">
                                  <p className="muted">{t(confirmRole ? 'familyPilot.readOnlyCalendars' : 'familyPilot.revokeWarning')}</p>
                                  {!!d.calendars && (
                                    <Row
                                      label={t('familyPilot.removeCalendars', { n: d.calendars })}
                                      hint={t('familyPilot.removeCalendarsHint')}
                                    >
                                      <Switch
                                        checked={removeCalendars}
                                        onChange={setRemoveCalendars}
                                        label={t('familyPilot.removeCalendars', { n: d.calendars })}
                                      />
                                    </Row>
                                  )}
                                  <div className="fs-actions">
                                    <button
                                      className="btn danger small"
                                      type="button"
                                      data-pilot={confirmRole ? 'confirmRole' : 'revoke'}
                                      onClick={() => {
                                        setConfirmId('');
                                        if (confirmRole) void pilot('changeRole', { uid: d.uid, role: 'reader', removeCalendars });
                                        else void pilot('revoke', { uid: d.uid, removeCalendars });
                                      }}
                                    >
                                      {t(confirmRole ? 'familyPilot.readOnly' : 'familyPilot.revoke')}
                                    </button>
                                    <button type="button" className="btn ghost small" onClick={() => setConfirmId('')}>
                                      {t('common.cancel')}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="fs-device-actions">
                                  <button
                                    type="button"
                                    className="btn small"
                                    data-pilot="changeRole"
                                    onClick={() => {
                                      if (d.role !== 'reader' && d.calendars) {
                                        setConfirmRole(true);
                                        setRemoveCalendars(false);
                                        setConfirmId(d.uid);
                                      } else void pilot('changeRole', { uid: d.uid, role: d.role === 'reader' ? 'editor' : 'reader' });
                                    }}
                                  >
                                    {t(d.role === 'reader' ? 'familyPilot.allowWrite' : 'familyPilot.readOnly')}
                                  </button>
                                  <button
                                    type="button"
                                    className="btn ghost small"
                                    data-pilot="askRevoke"
                                    onClick={() => {
                                      setConfirmRole(false);
                                      setRemoveCalendars(Boolean(d.calendars));
                                      setConfirmId(d.uid);
                                    }}
                                  >
                                    {t('familyPilot.revoke')}
                                  </button>
                                </div>
                              )}
                            </section>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </Group>
            )}

            {/* Automatic unified Wapp sync summary (no per-area switches) */}
            {s.role && (
              <Group title={t('familyPilot.areasTitle')} note={t('familyPilot.areasExcluded')}>
                <div className="set-card">
                  <Row label={t('familyPilot.areasAutoTitle')} hint={t('familyPilot.areasAutoHint')}>
                    <span className="fs-pill accent">
                      {t('familyPilot.areasActiveCount', { count: (s.enabledDomains ?? ['shopping']).length })}
                    </span>
                  </Row>
                </div>
              </Group>
            )}

            {/* Compact backup row + collapsed advanced details + clean disconnect */}
            <Group title={t('familyPilot.advancedGroup')}>
              <div className="set-card">
                <Row label={t('familyPilot.listBackupTitle')} hint={t('familyPilot.listBackupHint')}>
                  {actionBtn('backup')}
                  {fileBtn('restore', 'ghost')}
                </Row>
                <Row label={t('familyPilot.exit')} hint={t('familyPilot.exitShortHint')}>
                  {actionBtn('exit', { variant: 'danger' })}
                </Row>
              </div>

              {s.copy && (
                <section className="fs-card">
                  <strong>{t('familyPilot.copy')}</strong>
                  {itemList(s.copy)}
                </section>
              )}

              <details className="fs-details">
                <summary>{t('familyPilot.techDetailsTitle')}</summary>
                <div className="fs-details-body">
                  {s.uid && (
                    <div className="fs-detail-block">
                      <span className="fs-detail-label">{t('familyPilot.identifier')}</span>
                      {uidDisplay(s.uid)}
                    </div>
                  )}
                  {s.diagnostics && (
                    <div className="fs-detail-block">
                      <span className="fs-detail-label">{t('familyPilot.diagnostics')}</span>
                      <p className="fs-diag">
                        {t('familyPilot.diagEpoch', {
                          epoch: s.diagnostics.epoch,
                          active: s.diagnostics.active,
                          tombstones: s.diagnostics.tombstones,
                        })}
                      </p>
                      <p className="muted">{t('familyPilot.tombstoneHint')}</p>
                    </div>
                  )}
                  <div className="fs-detail-block">
                    <span className="fs-detail-label">{t('familyPilot.privacyTitle')}</span>
                    <p className="muted">{t('familyPilot.privacyNote')}</p>
                    <p className="muted">{t('familyPilot.costNote')}</p>
                  </div>
                </div>
              </details>
            </Group>
          </>
        )}

        {/* Show loaded separate copy on non-connected screens too if present */}
        {flow.view !== 'connected' && flow.view !== 'restore' && s.copy && (
          <section className="fs-card">
            <strong>{t('familyPilot.copy')}</strong>
            {itemList(s.copy)}
          </section>
        )}
      </fieldset>
    </div>
  );
}
