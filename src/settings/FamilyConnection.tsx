import { InvitationCamera } from './InvitationCamera';
import { useState } from 'react';
import { Modal, useModalClose } from '../components/Modal';
import { t } from '../i18n';
import { BUILTIN } from '../lib/shopping';
import { SYNC_DOMAINS } from '../lib/familyDomains';
import { regularFamily, guestPilot, cloudPilot, pilot, usePilot } from '../lib/familyPilot';
import './familyConnection.css';

const label = (id: string) => BUILTIN.find((i) => i.id === id)?.name;
function Done({ close }: { close: () => void }) {
  const dismiss = useModalClose(close);
  return (
    <button className="btn primary" onClick={dismiss}>
      {t('common.done')}
    </button>
  );
}
export function FamilyConnection() {
  const [open, setOpen] = useState(false);
  const s = usePilot();
  const [confirmId, setConfirmId] = useState('');
  const [rescan, setRescan] = useState(false);
  const [camera, setCamera] = useState(false);
  const [project, setProject] = useState('');
  const [copiedUid, setCopiedUid] = useState(false);
  const copyUid = (uid: string) => {
    void navigator.clipboard?.writeText(uid).then(() => {
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 1800);
    });
  };
  const close = () => {
    if (s.preview || s.exit || s.restore) void pilot('cancel');
    setCamera(false);
    setRescan(false);
    if (s.scanned) void pilot('dropScan');
    if (s.devices) void pilot('hideDevices');
    setConfirmId('');
    setOpen(false);
  };
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [role, setRole] = useState('reader');
  const status = s.status === 'binding-changed' || s.status === 'sequence-conflict' ? 'blocked' : s.status;
  const privacyNotice = (
    <section className="family-note">
      <strong>{t('familyPilot.privacyTitle')}</strong>
      <p className="muted">{t('familyPilot.privacyNote')}</p>
      <p className="muted">{t('familyPilot.costNote')}</p>
    </section>
  );
  const uidDisplay = (uid: string) => (
    <div className="family-id-row">
      <code>{uid}</code>
      <button type="button" className="btn small" onClick={() => copyUid(uid)}>
        {t(copiedUid ? 'familyPilot.copiedId' : 'familyPilot.copyId')}
      </button>
    </div>
  );
  const button = (
    action: Exclude<Parameters<typeof pilot>[0], 'boot' | 'changeRole' | 'reset' | 'cancel' | 'request' | 'restore' | 'toggleDomain'>,
    arg?: unknown,
    primary = false,
  ) => (
    <button
      type="button"
      className={primary ? 'btn primary' : 'btn'}
      data-pilot={action}
      onClick={() => {
        if (action === 'preview') setChoices({});
        if (action === 'join' || action === 'dropScan') setRescan(false);
        if (action === 'invite') setRole('reader');
        void pilot(action, arg);
      }}
    >
      {t(guestPilot && s.code && action === 'check' ? 'familyPilot.acceptGuest' : `familyPilot.${action}`)}
    </button>
  );
  const file = (action: 'request' | 'restore' | 'scan' | 'configure') => (
    <label>
      {t(`familyPilot.${action}`)}
      <input
        type="file"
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
  const cancel = (
    <button className="btn" onClick={() => void pilot('cancel')}>
      {t('common.cancel')}
    </button>
  );
  const rows = (list: { label?: string; itemId: string; qty: number }[]) =>
    list.length ? (
      list.map((r) => (
        <div key={r.itemId}>
          {r.label ?? label(r.itemId)} × {r.qty}
        </div>
      ))
    ) : (
      <p>{t('familyPilot.empty')}</p>
    );
  return (
    <>
      <button className="btn" data-pilot="open" onClick={() => setOpen(true)}>
        {t('familyPilot.title')}
      </button>
      {open && (
        <Modal label={t('familyPilot.title')} onClose={close}>
          <div className="modal family-connection">
            <header>
              <h2>{t('familyPilot.title')}</h2>
              <Done close={close} />
            </header>
            <div className="family-body">
              <p className="muted">
                {t(
                  regularFamily
                    ? 'familyPilot.regularIntro'
                    : guestPilot
                      ? 'familyPilot.guestIntro'
                      : cloudPilot
                        ? 'familyPilot.cloudIntro'
                        : 'familyPilot.intro',
                )}
              </p>
              {guestPilot && s.project && <p>{t('familyPilot.destination', { project: s.project })}</p>}
              {cloudPilot && s.project && <p>{t('familyPilot.verified', { project: s.project })}</p>}
              <strong role="status" data-status={status} data-pending={s.pending}>
                {status === 'synced' && (s.pending || s.saving)
                  ? t('familyPilot.transferring')
                  : status === 'epoch-changed'
                    ? t('familyPilot.epochChanged')
                    : t(`familyPilot.${status}`)}{' '}
                {s.role && s.role !== status && ' · ' + t(`familyPilot.${s.role}`)}
              </strong>
              {s.saving && <p>{t('familyPilot.saving')}</p>}
              {!!s.pending && <p>{t('familyPilot.pending', { count: s.pending })}</p>}
              {s.error && <p role="alert">{t('familyPilot.error')}</p>}
              <fieldset disabled={s.busy || s.saving}>
                {s.exit ? (
                  <>
                    <p>{t('familyPilot.warning')}</p>
                    {['admin-required', 'owner-recovery'].includes(s.exit.remote) && <p>{t('familyPilot.remaining')}</p>}
                    {button('disconnect')}
                    {cancel}
                  </>
                ) : s.restore ? (
                  <>
                    {rows(s.restore)}
                    {button('acceptCopy')}
                    {cancel}
                  </>
                ) : s.preview ? (
                  <>
                    <p>{t('familyPilot.hint')}</p>
                    {s.preview.lines.length === 0 && <p>{t('familyPilot.empty')}</p>}
                    {s.preview.lines.map((l) => (
                      <label key={l.itemId}>
                        {l.label ?? label(l.itemId)}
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
                    <p>{t('familyPilot.privateOnly', { count: s.preview.privateOnly })}</p>
                    {button(
                      'confirm',
                      Object.entries(choices)
                        .filter(([, mode]) => mode)
                        .map(([itemId, mode]) => ({ itemId, mode })),
                      true,
                    )}
                    {cancel}
                  </>
                ) : (
                  <>
                    {guestPilot && !s.role && !s.joined && !s.blocked ? (
                      <>
                        {regularFamily && s.ownerSetup && !s.uid ? (
                          <section>
                            {privacyNotice}
                            {button('enroll', undefined, true)}
                            {button('clearProject')}
                          </section>
                        ) : camera ? (
                          <InvitationCamera close={() => setCamera(false)} />
                        ) : s.scanned ? (
                          <section>
                            <p>{t('familyPilot.consent')}</p>
                            {privacyNotice}
                            {button('join', undefined, true)}
                            {button('dropScan')}
                          </section>
                        ) : (
                          <>
                            {regularFamily && !s.uid && (
                              <details>
                                <summary>{t('familyPilot.first')}</summary>
                                <p>{t('familyPilot.ownerHint')}</p>
                                {file('configure')}
                              </details>
                            )}
                            {regularFamily && s.ownerSetup && s.uid && !s.code && (
                              <section>
                                <p>{t('familyPilot.cloudOwner')}</p>
                                {uidDisplay(s.uid)}
                              </section>
                            )}
                            {s.code && (
                              <section>
                                <p>
                                  {t('familyPilot.compare')} <strong data-pilot="comparison">{s.code}</strong>
                                </p>
                                <p>{t('familyPilot.guestWait')}</p>
                              </section>
                            )}
                            {s.uid && button('check', s.code, true)}
                            {s.code && !rescan ? (
                              <button className="btn" type="button" onClick={() => setRescan(true)}>
                                {t('familyPilot.rescan')}
                              </button>
                            ) : (
                              <>
                                <button className="btn" type="button" data-pilot="camera" onClick={() => setCamera(true)}>
                                  {t('familyPilot.camera')}
                                </button>
                                {file('scan')}
                              </>
                            )}
                          </>
                        )}
                        {s.uid && button('exit')}
                      </>
                    ) : !s.uid ? (
                      <>
                        {s.remote && s.remote !== 'inactive' && <p>{t('familyPilot.remaining')}</p>}
                        {cloudPilot && !s.project ? (
                          <>
                            <label>
                              {t('familyPilot.project')}
                              <input
                                data-pilot="project"
                                autoCapitalize="none"
                                spellCheck={false}
                                maxLength={30}
                                value={project}
                                onChange={(e) => setProject(e.target.value)}
                              />
                            </label>
                            {button('validate', project.trim(), true)}
                          </>
                        ) : (
                          button('enroll', undefined, true)
                        )}
                      </>
                    ) : (
                      <>
                        {!s.role && !s.blocked && (
                          <>
                            <p>{t(cloudPilot ? 'familyPilot.cloudOwner' : 'familyPilot.owner')}</p>
                            <code>{s.uid}</code>
                            {s.code ? (
                              <p>
                                {t('familyPilot.compare')} <strong>{s.code}</strong>
                              </p>
                            ) : (
                              file('request')
                            )}
                            {button('check')}
                          </>
                        )}
                        {s.role && !s.joined && button('preview', undefined, true)}
                        {s.joined && (
                          <>
                            <strong>{t(s.active ? 'familyPilot.active' : 'familyPilot.personalActive')}</strong>
                            {button(s.active ? 'private' : 'family')}
                            {s.conflicts?.map((c) => (
                              <section key={c.id}>
                                <strong>{c.label ?? label(c.id)}</strong>
                                <p>{t('familyPilot.diff', { local: c.local, remote: c.remote })}</p>
                                {button('discard', c.id)}
                              </section>
                            ))}
                            {button('backup')}
                          </>
                        )}
                        {status === 'epoch-changed' && button('reconnectEpoch', undefined, true)}
                        {s.role && (
                          <details>
                            <summary>{t('familyPilot.identifier')}</summary>
                            {uidDisplay(s.uid)}
                          </details>
                        )}
                        {s.role && s.diagnostics && (
                          <details>
                            <summary>{t('familyPilot.diagnostics')}</summary>
                            <p className="family-diag">
                              {t('familyPilot.diagEpoch', {
                                epoch: s.diagnostics.epoch,
                                active: s.diagnostics.active,
                                tombstones: s.diagnostics.tombstones,
                              })}
                            </p>
                            <p className="muted">{t('familyPilot.tombstoneHint')}</p>
                          </details>
                        )}
                        {s.role && (
                          <details>
                            <summary>{t('familyPilot.areasTitle')}</summary>
                            <p className="muted">{t('familyPilot.areasHint')}</p>
                            <div className="family-areas">
                              {SYNC_DOMAINS.map((dom) => {
                                const enabled = dom === 'shopping' || (s.enabledDomains ?? ['shopping']).includes(dom);
                                const canToggle = s.role === 'admin' && dom !== 'shopping';
                                return (
                                  <div key={dom} className="family-area-row">
                                    <span>{t(`familyPilot.areas.${dom}`)}</span>
                                    {canToggle ? (
                                      <button
                                        type="button"
                                        className={`btn small${enabled ? ' primary' : ''}`}
                                        aria-pressed={enabled}
                                        data-pilot={`domain-${dom}`}
                                        onClick={() => void pilot('toggleDomain', dom)}
                                      >
                                        {t(enabled ? 'familyPilot.areaOn' : 'familyPilot.areaOff')}
                                      </button>
                                    ) : (
                                      <strong className="muted">{t(enabled ? 'familyPilot.areaOn' : 'familyPilot.areaOff')}</strong>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                            <p className="muted">{t('familyPilot.areasExcluded')}</p>
                          </details>
                        )}
                        {s.role === 'admin' && !s.qr && (
                          <>
                            {s.devices ? (
                              <section>
                                {s.devices.length === 0 && <p>{t('familyPilot.noDevices')}</p>}
                                {s.devices.map((d) => (
                                  <section key={d.uid}>
                                    <code>{d.uid}</code>
                                    <strong>{t(`familyPilot.${d.role}`)}</strong>
                                    {confirmId === d.uid ? (
                                      <>
                                        <p>{t('familyPilot.revokeWarning')}</p>
                                        <button
                                          className="btn"
                                          type="button"
                                          data-pilot="revoke"
                                          onClick={() => {
                                            setConfirmId('');
                                            void pilot('revoke', d.uid);
                                          }}
                                        >
                                          {t('familyPilot.revoke')}
                                        </button>
                                        <button type="button" className="btn" onClick={() => setConfirmId('')}>
                                          {t('common.cancel')}
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          className="btn"
                                          data-pilot="changeRole"
                                          onClick={() =>
                                            void pilot('changeRole', { uid: d.uid, role: d.role === 'reader' ? 'editor' : 'reader' })
                                          }
                                        >
                                          {t(d.role === 'reader' ? 'familyPilot.allowWrite' : 'familyPilot.readOnly')}
                                        </button>
                                        <button type="button" className="btn" data-pilot="askRevoke" onClick={() => setConfirmId(d.uid)}>
                                          {t('familyPilot.revoke')}
                                        </button>
                                      </>
                                    )}
                                  </section>
                                ))}
                                {button('hideDevices')}
                              </section>
                            ) : (
                              button('devices')
                            )}
                          </>
                        )}
                        {s.role === 'admin' &&
                          (!s.qr ? (
                            button('invite')
                          ) : (
                            <section>
                              {(regularFamily || cloudPilot) && <p>{t('familyPilot.share')}</p>}
                              <a href={s.qr} download="homewally-invite.png">
                                <img src={s.qr} alt={t('familyPilot.qr')} />
                                {t('familyPilot.qr')}
                              </a>
                              {s.approval ? (
                                <>
                                  <p>
                                    {t('familyPilot.compare')} <strong>{s.approval}</strong>
                                  </p>
                                  <select aria-label={t('familyPilot.approve')} value={role} onChange={(e) => setRole(e.target.value)}>
                                    <option value="reader">{t('familyPilot.reader')}</option>
                                    <option value="editor">{t('familyPilot.editor')}</option>
                                  </select>
                                  {button('approve', { role, code: s.approval })}
                                </>
                              ) : (
                                button('inspect')
                              )}
                              {button('cancelInvite')}
                            </section>
                          ))}
                        {button('exit')}
                      </>
                    )}
                    {!camera && file('restore')}
                    {s.copy && (
                      <section>
                        <strong>{t('familyPilot.copy')}</strong>
                        {rows(s.copy)}
                      </section>
                    )}
                  </>
                )}
              </fieldset>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
