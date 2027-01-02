import { useTestResult } from './useTestResult';
import { useHasDraft, useSettingsDraft } from './drafts';
import { Fragment, useState, useLayoutEffect, useRef } from 'react';
import type { CalendarSource } from '../types';
import { useStore } from '../store';
import { linkHelp, newCalendar } from '../lib/config';
import { testCalendarLink } from '../lib/events';
import { checkProxy, normalizeIcsUrl, proxyOf } from '../lib/icsFetch';
import { useLocalEvents } from '../lib/localEvents';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PersonPicker } from '../components/PersonPicker';
import { ViewTabs } from '../components/ViewTabs';
import { Fold, Group, Row, Stepper, Switch } from './controls';
import { ViewTab } from './ViewTab';
import { HolidaysTab } from './HolidaysTab';
import { capabilities } from '../native/platform';
import { androidKey, icsKey } from '../lib/sharedCalendarPublisher';
import { BusyOnly, FamilyCalendars, ShareCalendar, useIsShared } from './CalendarSharing';
import { listAndroidCalendars, syncAndroidCalendarEvents, useNativeCalendars, type NativeCalendarOptions } from '../native/calendarBridge';
import {
  fetchCalDavTodos,
  fetchCardDavBirthdays,
  normalizeDavUrl,
  syncCalDavAccount,
  useDavAccounts,
  type DavAccount,
  type DavAccountKind,
} from '../lib/davClient';
import { birthdays as birthdaysStore } from '../lib/birthdays';
import { planBirthdayImport } from '../lib/vcard';
import { newPinboardNote, pinboardNotes } from '../lib/pinboard';
import { uid } from '../lib/id';
import { t } from '../i18n';

export type CalendarSection = 'sources' | 'view' | 'holidays';

const SECTIONS: { id: CalendarSection; label: () => string }[] = [
  { id: 'sources', label: () => t('settings.calendars.sectionSources') },
  { id: 'view', label: () => t('settings.calendars.sectionView') },
  { id: 'holidays', label: () => t('settings.calendars.sectionHolidays') },
];

type TestState = { busy: true } | { busy: false; ok: true; text: string } | { busy: false; ok: false; text: string };

export function CalendarsTab({ initialSection = 'sources' }: { initialSection?: CalendarSection }) {
  const [section, setSection] = useState<CalendarSection>(initialSection);
  const { calendars, settings, updateSettings } = useStore();
  const { events: locals, clear: clearLocals } = useLocalEvents();
  const [proxy, setProxy, clearProxy] = useSettingsDraft('proxy.url', settings.proxyUrl);
  const [proxyKey, setProxyKey, clearKey] = useSettingsDraft('proxy.key', settings.proxyKey);
  const [proxyTest, setProxyTest] = useTestResult<TestState>();
  const [askClearLocal, setAskClearLocal] = useState(false);

  const [adding, setAdding] = useState(useHasDraft('ics.'));
  const dav = useDavAccounts().state;
  const device = useNativeCalendars().state;
  const loads = calendars.length > 0 || (dav.enabled && dav.accounts.length > 0);
  const hasProxyField = !capabilities.nativeHttp && (adding || loads || Boolean(settings.proxyUrl) || Boolean(proxy));

  const advanced = useRef<HTMLDetailsElement>(null);
  const needsProxy = !capabilities.nativeHttp && !settings.proxyUrl;
  const openAdvanced = () => {
    if (!advanced.current) return;
    advanced.current.open = true;
    advanced.current.scrollIntoView({ block: 'start' });
    advanced.current.querySelector('input')?.focus({ preventScroll: true });
  };

  const proxyRevision = useRef(0);
  const saveProxy = async () => {
    const req = ++proxyRevision.current;
    const url = proxy.trim().replace(/\/+$/, '');
    const key = proxyKey.trim();
    clearProxy();
    clearKey();
    updateSettings({ proxyUrl: url, proxyKey: key });
    if (!url) return setProxyTest(null);
    setProxyTest({ busy: true });
    const result = await checkProxy({ url, key });
    if (proxyRevision.current === req) setProxyTest({ busy: false, ...result });
  };

  return (
    <div className="form">
      <ViewTabs<CalendarSection>
        options={SECTIONS.map((s) => ({ id: s.id, label: s.label() }))}
        value={section}
        ariaLabel={t('settings.tabs.calendars')}
        onChange={setSection}
      />

      {section === 'view' && <ViewTab />}
      {section === 'holidays' && <HolidaysTab />}
      {section === 'sources' && (
        <>
          {askClearLocal && (
            <ConfirmDialog
              title={t('settings.calendars.localClearTitle')}
              confirmLabel={t('settings.calendars.localClearConfirm')}
              onConfirm={() => {
                clearLocals();
                setAskClearLocal(false);
              }}
              onClose={() => setAskClearLocal(false)}
            >
              <p>{t('settings.calendars.localClearBody', { n: locals.length })}</p>
            </ConfirmDialog>
          )}

          {needsProxy && (adding || loads) && (
            <div className="row-actions">
              <p className="help">{t('settings.calendars.noProxy')}</p>
              <button type="button" className="btn" onClick={openAdvanced}>
                {t('settings.calendars.setUpProxy')}
              </button>
            </div>
          )}

          <div className="cal-account">
            <div className="cal-account-head">
              <strong>{t('settings.calendars.subscribed')}</strong>
            </div>
            {calendars.map((c) => (
              <CalendarRow key={c.id} cal={c} />
            ))}
            <p className="muted cal-empty">{t(calendars.length ? 'settings.calendars.assignHelp' : 'settings.calendars.empty')}</p>
            {adding ? (
              <AddCalendar onClose={() => setAdding(false)} />
            ) : (
              <div className="add-box">
                <div className="row-actions">
                  <button type="button" className="btn primary" onClick={() => setAdding(true)}>
                    {t('settings.calendars.add')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {capabilities.nativeCalendar && (adding || device.enabled) && <AndroidCalendarSection />}
          {(adding || dav.enabled) && <DavAccountsSection />}

          <FamilyCalendars />

          <Group title={t('settings.calendars.localTitle')} note={t('settings.calendars.localNote')}>
            <div className="set-card">
              <Row label={t('settings.calendars.localEnable')} hint={t('settings.calendars.localEnableHint')}>
                <Switch
                  checked={settings.localCalendarEnabled}
                  onChange={(v) => updateSettings({ localCalendarEnabled: v })}
                  label={t('settings.calendars.localEnable')}
                />
              </Row>
            </div>
          </Group>

          {(loads || hasProxyField || locals.length > 0) && (
            <Fold ref={advanced}>
              {(loads || locals.length > 0) && (
                <div className="set-card">
                  {loads && (
                    <Row label={t('settings.device.refresh')} hint={t('settings.device.refreshHint')}>
                      <Stepper
                        value={settings.refreshMinutes}
                        min={1}
                        max={120}
                        unit={t('common.minutesShort')}
                        onChange={(refreshMinutes) => updateSettings({ refreshMinutes })}
                      />
                    </Row>
                  )}
                  {locals.length > 0 && (
                    <Row label={t('settings.calendars.localStored')} hint={t('settings.calendars.localCount', { n: locals.length })}>
                      <button className="btn danger" onClick={() => setAskClearLocal(true)}>
                        {t('settings.calendars.localClear')}
                      </button>
                    </Row>
                  )}
                </div>
              )}
              {hasProxyField && (
                <div className="field">
                  <span>{t('settings.calendars.proxy')}</span>
                  <div className="copy-row">
                    <input
                      className="copy-row-input"
                      value={proxy}
                      placeholder="https://homewally-ics-proxy.NAME.workers.dev"
                      onChange={(e) => {
                        proxyRevision.current++;
                        setProxyTest(null);
                        setProxy(e.target.value);
                      }}
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                    <button className="btn primary" onClick={saveProxy} disabled={proxyTest?.busy}>
                      {t('settings.calendars.saveTest')}
                    </button>
                  </div>
                  <input
                    className="proxy-key"
                    type="password"
                    value={proxyKey}
                    placeholder={t('settings.calendars.keyPlaceholder')}
                    aria-label={t('settings.calendars.keyLabel')}
                    onChange={(e) => {
                      proxyRevision.current++;
                      setProxyTest(null);
                      setProxyKey(e.target.value);
                    }}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                  {proxyTest && !proxyTest.busy && <p className={proxyTest.ok ? 'success' : 'error'}>{proxyTest.text}</p>}
                </div>
              )}
            </Fold>
          )}
        </>
      )}
    </div>
  );
}

function AndroidCalendarSection() {
  const { state, update } = useNativeCalendars();
  const { members, deviceMemberId } = useStore();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const loadList = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const list = await listAndroidCalendars();
      setStatus(t('settings.calendars.nativeLoaded', { n: list.length }));
    } catch {
      setStatus(t('settings.calendars.nativeDenied'));
    } finally {
      setBusy(false);
    }
  };

  const syncNow = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const count = await syncAndroidCalendarEvents();
      setStatus(t('settings.calendars.nativeSynced', { n: count }));
    } catch {
      setStatus(t('settings.calendars.nativeDenied'));
    } finally {
      setBusy(false);
    }
  };

  const toggleCal = (id: string) => {
    const next = state.selectedIds.includes(id) ? state.selectedIds.filter((x) => x !== id) : [...state.selectedIds, id];
    const isNew = !state.options[id] && deviceMemberId !== null;
    update({ selectedIds: next, ...(isNew ? { options: { ...state.options, [id]: { memberIds: [deviceMemberId] } } } : {}) });
  };
  const patchOptions = (id: string, patch: Partial<NativeCalendarOptions>) =>
    update({ options: { ...state.options, [id]: { ...(state.options[id] ?? { memberIds: [] }), ...patch } } });

  const writable = state.cachedCalendars.filter((c) => c.writable);

  return (
    <Group title={t('settings.calendars.nativeCalTitle')} note={t('settings.calendars.nativeCalNote')}>
      <div className="set-card">
        <Row label={t('settings.calendars.nativeCalEnable')} hint={t('settings.calendars.nativeCalEnableHint')}>
          <Switch checked={state.enabled} onChange={(enabled) => update({ enabled })} label={t('settings.calendars.nativeCalEnable')} />
        </Row>
        {state.enabled && (
          <>
            <Row label={t('settings.calendars.nativeCalDiscover')} hint={status ?? undefined}>
              <div className="row-actions">
                <button type="button" className="btn" disabled={busy} onClick={() => void loadList()}>
                  {t('settings.calendars.nativeCalLoadBtn')}
                </button>
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy || state.selectedIds.length === 0}
                  onClick={() => void syncNow()}
                >
                  {t('settings.calendars.nativeCalSyncBtn')}
                </button>
              </div>
            </Row>
            {state.cachedCalendars.map((cal) => {
              const selected = state.selectedIds.includes(cal.id);
              const options = state.options[cal.id];
              const memberIds = options?.memberIds ?? [];
              return (
                <Fragment key={cal.id}>
                  <Row label={cal.name} hint={cal.accountName || undefined}>
                    <Switch checked={selected} onChange={() => toggleCal(cal.id)} label={cal.name} />
                  </Row>
                  {selected && (
                    <div className="cal-row">
                      {members.length > 0 && (
                        <PersonPicker
                          mode="multi"
                          className="assign"
                          chipClassName="cal-assign-chip"
                          members={members}
                          selectedIds={memberIds}
                          label={`${cal.name}: ${t('settings.calendars.people')}`}
                          onToggle={(m, on) =>
                            patchOptions(cal.id, { memberIds: on ? memberIds.filter((id) => id !== m.id) : [...memberIds, m.id] })
                          }
                        />
                      )}
                      <BusyOnly
                        name={cal.name}
                        shareKey={androidKey(cal.id)}
                        busyOnly={Boolean(options?.busyOnly)}
                        onChange={(busyOnly) => patchOptions(cal.id, { busyOnly })}
                      />
                      <ShareCalendar
                        shareKey={androidKey(cal.id)}
                        name={cal.name}
                        memberIds={memberIds}
                        busyOnly={Boolean(options?.busyOnly)}
                        phone
                      />
                    </div>
                  )}
                </Fragment>
              );
            })}
            {writable.length > 0 && (
              <Row label={t('settings.calendars.nativeCalWriteTarget')} hint={t('settings.calendars.nativeCalWriteHint')}>
                <select
                  aria-label={t('settings.calendars.nativeCalWriteTarget')}
                  value={state.defaultWriteCalendarId ?? ''}
                  onChange={(e) => update({ defaultWriteCalendarId: e.target.value || undefined })}
                >
                  <option value="">–</option>
                  {writable.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Row>
            )}
          </>
        )}
      </div>
    </Group>
  );
}

async function runDavAccountSync(acc: DavAccount): Promise<string> {
  if (acc.kind === 'caldav') {
    const count = await syncCalDavAccount(acc);
    return t('settings.calendars.davSyncedEvents', { n: count });
  }
  if (acc.kind === 'vtodo') {
    const items = await fetchCalDavTodos(acc);
    let added = 0;
    pinboardNotes.set((cur) => {
      const existingTexts = new Set(cur.map((x) => x.text.trim().toLowerCase()));
      const next = [...cur];
      for (const item of items) {
        if (existingTexts.has(item.text.trim().toLowerCase())) continue;
        existingTexts.add(item.text.trim().toLowerCase());
        const base = newPinboardNote([]);
        next.push({ ...base, text: item.text, done: item.done, ...(item.due ? { due: item.due } : {}) });
        added += 1;
      }
      return next;
    });
    return t('settings.calendars.davSyncedTodos', { n: added });
  }
  const contacts = await fetchCardDavBirthdays(acc);
  const plan = planBirthdayImport(birthdaysStore.get(), contacts);
  const createdAt = Date.now();
  if (plan.toAdd.length || plan.toEnrichYear.length) {
    birthdaysStore.set((cur) => {
      const enriched = cur.map((b) => {
        const hit = plan.toEnrichYear.find((e) => e.id === b.id);
        return hit ? { ...b, year: hit.year } : b;
      });
      return [
        ...enriched,
        ...plan.toAdd.map((item) => ({
          id: uid(),
          name: item.name,
          month: item.month,
          day: item.day,
          ...(item.year ? { year: item.year } : {}),
          createdAt,
        })),
      ];
    });
  }
  return t('settings.calendars.davSyncedBirthdays', { n: plan.toAdd.length + plan.toEnrichYear.length });
}

function DavAccountsSection() {
  const { state, setEnabled, upsertAccount, removeAccount } = useDavAccounts();
  const [label, setLabel] = useSettingsDraft('dav.label');
  const [draftKind, setKind] = useSettingsDraft('dav.kind', 'caldav');
  const kind = draftKind as DavAccountKind;
  const [url, setUrl] = useSettingsDraft('dav.url');
  const [username, setUsername] = useSettingsDraft('dav.username');
  const [password, setPassword] = useSettingsDraft('dav.password');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [status, setStatus] = useTestResult<TestState>();

  const addAccount = () => {
    const cleanUrl = normalizeDavUrl(url);
    if (!cleanUrl) {
      setStatus({ busy: false, ok: false, text: t('settings.calendars.fullLink') });
      return;
    }
    upsertAccount({
      id: uid(),
      label: label.trim() || new URL(cleanUrl).hostname,
      kind,
      url: cleanUrl,
      username: username.trim(),
      password,
      enabled: true,
    });
    setKind('caldav');
    setLabel('');
    setUrl('');
    setUsername('');
    setPassword('');
    setStatus({ busy: false, ok: true, text: t('settings.calendars.davAdded') });
  };

  const syncAccount = async (acc: DavAccount) => {
    setBusyId(acc.id);
    setStatus(null);
    try {
      setStatus({ busy: false, ok: true, text: await runDavAccountSync(acc) });
    } catch (e) {
      setStatus({ busy: false, ok: false, text: e instanceof Error && e.message ? e.message : t('events.unreachable') });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Group title={t('settings.calendars.davTitle')} note={t('settings.calendars.davNote')}>
      <div className="set-card">
        <Row label={t('settings.calendars.davEnable')} hint={t('settings.calendars.davEnableHint')}>
          <Switch checked={state.enabled} onChange={setEnabled} label={t('settings.calendars.davEnable')} />
        </Row>
        {state.enabled && (
          <>
            {state.accounts.map((acc) => (
              <Row key={acc.id} label={`${acc.label} (${acc.kind.toUpperCase()})`} hint={acc.url}>
                <div className="row-actions">
                  <button type="button" className="btn" disabled={!!busyId} onClick={() => void syncAccount(acc)}>
                    {busyId === acc.id ? t('waste.icsSubLoading') : t('settings.calendars.davSyncBtn')}
                  </button>
                  <button type="button" className="btn danger" aria-label={t('common.remove')} onClick={() => removeAccount(acc.id)}>
                    ✕
                  </button>
                </div>
              </Row>
            ))}
            <div className="add-box">
              <div className="field-row">
                <label className="field">
                  <span>{t('settings.calendars.davKindLabel')}</span>
                  <select value={kind} onChange={(e) => setKind(e.target.value as DavAccountKind)}>
                    <option value="caldav">{t('settings.calendars.davKindCaldav')}</option>
                    <option value="vtodo">{t('settings.calendars.davKindVtodo')}</option>
                    <option value="carddav">{t('settings.calendars.davKindCarddav')}</option>
                  </select>
                </label>
                <label className="field">
                  <span>{t('settings.calendars.nameOptional')}</span>
                  <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Nextcloud / iCloud" />
                </label>
              </div>
              <label className="field">
                <span>{t('settings.calendars.davUrlLabel')}</span>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://cloud.example.de/remote.php/dav/calendars/user/family/"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>{t('settings.calendars.davUserLabel')}</span>
                  <input value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="off" autoCorrect="off" />
                </label>
                <label className="field">
                  <span>{t('settings.calendars.davPassLabel')}</span>
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
              </div>
              <div className="row-actions">
                <button type="button" className="btn primary" disabled={!!busyId || !url.trim()} onClick={addAccount}>
                  {t('common.add')}
                </button>
                {status && !status.busy && (
                  <span role="status" className={status.ok ? 'success' : 'error'}>
                    {status.text}
                  </span>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Group>
  );
}

function AddCalendar({ onClose }: { onClose: () => void }) {
  const { calendars, upsertCalendar, members, settings } = useStore();
  const [name, setName] = useSettingsDraft('ics.name');
  const [url, setUrl] = useSettingsDraft('ics.url');
  const [adding, setAdding] = useTestResult<TestState>();
  const revision = useRef(0);
  useLayoutEffect(
    () => () => {
      revision.current++;
    },
    [url, name],
  );
  const [showHelp, setShowHelp] = useState(() => calendars.length === 0);

  const add = async (force = false) => {
    const request = ++revision.current;
    const link = url.trim();
    if (!/^(https?|webcals?):\/\//i.test(link)) {
      setAdding({ busy: false, ok: false, text: t('settings.calendars.fullLink') });
      return;
    }
    let calName = name.trim();
    if (!force) {
      setAdding({ busy: true });
      try {
        const res = await testCalendarLink(proxyOf(settings), link);
        if (request !== revision.current) return;
        calName ||= res.name ?? '';
      } catch (e) {
        if (request !== revision.current) return;
        setAdding({ busy: false, ok: false, text: e instanceof Error ? e.message : String(e) });
        return;
      }
    }
    // preselect nobody, but if exactly one person exists, assign it
    upsertCalendar(newCalendar(calName, link, members.length === 1 ? [members[0].id] : []));
    setName('');
    setUrl('');
    setAdding(null);
    onClose();
  };

  return (
    <div className="add-box">
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <strong>{t('settings.calendars.add')}</strong>
        <button className="link" onClick={() => setShowHelp((v) => !v)}>
          {showHelp ? t('settings.calendars.hideHelp') : t('settings.calendars.whereLink')}
        </button>
      </div>
      {showHelp && (
        <dl className="help link-help">
          {linkHelp().map((h) => (
            <div key={h.label}>
              <dt>
                {h.icon} {h.label}
              </dt>
              <dd>{h.help}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="field-row">
        <label className="field">
          <span>{t('settings.calendars.nameOptional')}</span>
          <input
            value={name}
            placeholder={t('settings.calendars.namePlaceholder')}
            onChange={(e) => {
              setAdding(null);
              setName(e.target.value);
            }}
          />
        </label>
        <label className="field">
          <span>{t('settings.calendars.link')}</span>
          <input
            value={url}
            placeholder="https://…/basic.ics"
            onChange={(e) => {
              setAdding(null);
              setUrl(e.target.value);
            }}
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
      </div>
      <div className="row-actions">
        <button className="btn primary" disabled={!url.trim() || adding?.busy} onClick={() => add()}>
          {adding?.busy ? t('common.checking') : t('settings.calendars.checkAdd')}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setName('');
            setUrl('');
            onClose();
          }}
        >
          {t('common.cancel')}
        </button>
        {adding && !adding.busy && !adding.ok && (
          <>
            <span className="error">{adding.text}</span>
            {/^(https?|webcals?):\/\//i.test(url.trim()) && (
              <button className="btn" onClick={() => add(true)}>
                {t('settings.calendars.addAnyway')}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(normalizeIcsUrl(url)).hostname;
  } catch {
    return t('settings.calendars.invalidLink');
  }
}

function CalendarRow({ cal }: { cal: CalendarSource }) {
  const { members, patchCalendar, removeCalendar, toggleCalendarMember, settings } = useStore();
  const [test, setTest] = useTestResult<TestState>();
  const [askRemove, setAskRemove] = useState(false);

  const run = async () => {
    setTest({ busy: true });
    try {
      const res = await testCalendarLink(proxyOf(settings), cal.url);
      setTest({ busy: false, ok: true, text: t('settings.calendars.testOk', { n: res.upcoming }) });
    } catch (e) {
      setTest({ busy: false, ok: false, text: e instanceof Error ? e.message : String(e) });
    }
  };

  const host = hostOf(cal.url);
  const shared = useIsShared(icsKey(cal.id));

  return (
    <div className={`cal-row ${cal.enabled ? '' : 'disabled'}`}>
      <Switch checked={cal.enabled} onChange={(enabled) => patchCalendar(cal.id, { enabled })} label={t('settings.calendars.show')} />
      <div className="cal-name">
        <input
          value={cal.name}
          onChange={(e) => patchCalendar(cal.id, { name: e.target.value })}
          aria-label={t('settings.calendars.calName')}
        />
        <span className="cal-url" title={host}>
          {host}
        </span>
        <span className="row-actions">
          {cal.memberIds.length === 0 && <span className="badge warn">{t('settings.calendars.unassigned')}</span>}
          {test?.busy && <span className="badge">{t('settings.calendars.checkingSmall')}</span>}
          {test && !test.busy && <span className={`badge ${test.ok ? 'ok' : 'err'}`}>{test.text}</span>}
        </span>
      </div>
      {members.length > 0 ? (
        <PersonPicker
          mode="multi"
          className="assign"
          chipClassName="cal-assign-chip"
          members={members}
          selectedIds={cal.memberIds}
          label={t('settings.calendars.people')}
          titleFor={(m, on) => (on ? t('settings.calendars.unassign', { name: m.name }) : t('settings.calendars.assign', { name: m.name }))}
          onToggle={(m) => toggleCalendarMember(cal.id, m.id)}
        />
      ) : (
        <div className="assign" aria-label={t('settings.calendars.people')}>
          <span className="muted small">{t('settings.calendars.noPeople')}</span>
        </div>
      )}
      <div className="row-actions">
        <BusyOnly
          name={cal.name}
          shareKey={icsKey(cal.id)}
          busyOnly={Boolean(cal.busyOnly)}
          onChange={(busyOnly) => patchCalendar(cal.id, { busyOnly })}
        />
        <button type="button" className="btn" onClick={run} disabled={test?.busy}>
          {t('settings.calendars.test')}
        </button>
        <button type="button" className="btn danger" aria-label={t('common.remove')} onClick={() => setAskRemove(true)}>
          ✕
        </button>
      </div>
      <ShareCalendar
        shareKey={icsKey(cal.id)}
        name={cal.name}
        memberIds={cal.memberIds}
        busyOnly={Boolean(cal.busyOnly)}
        paused={!cal.enabled}
      />
      {askRemove && (
        <ConfirmDialog
          title={t('common.remove')}
          confirmLabel={t('common.remove')}
          onConfirm={() => {
            removeCalendar(cal.id);
            setAskRemove(false);
          }}
          onClose={() => setAskRemove(false)}
        >
          <p>{t('settings.calendars.confirmRemove', { name: cal.name })}</p>
          {shared && <p>{t('settings.calendars.shareGone')}</p>}
        </ConfirmDialog>
      )}
    </div>
  );
}
