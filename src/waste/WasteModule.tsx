import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, startOfWeek } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionState, useSessionTab } from '../lib/hooks';
import { playSound } from '../lib/sounds';
import {
  WASTE_ICS_SYNC_INTERVAL_MS,
  WASTE_PRESETS,
  collectionsInRange,
  moveWaste,
  newWasteBin,
  nextCollectionForBin,
  parseYmd,
  planWasteImport,
  previewWasteImport,
  restoreSkippedWaste,
  skipWaste,
  syncWasteFromIcs,
  useWaste,
  useWasteSettings,
  wasteBinBodyColor,
  wasteCountdown,
  wasteDays,
  wasteSettingsStore,
  wasteStore,
  type WasteBin,
  type WasteBinKind,
  type WasteCollection,
  type WasteImportRow,
  type WasteMove,
  type WasteSkip,
} from '../lib/waste';
import { fetchIcs, proxyOf } from '../lib/events';
import { onWasteRequest, type WasteDestination } from '../lib/wasteNav';
import { useStore } from '../store';
import { WasteBinSvg } from './WasteBinSvg';
import { WasteEditor } from './WasteEditor';
import { WasteCarousel, WasteList } from './WasteCarousel';
import { IcsSubscriptionDialog, ImportDialog, ShiftDialog, WasteDialog, scheduleSummary } from './WasteDialogs';
import './waste.css';

const QUICK_SET: WasteBinKind[] = ['residual', 'paper', 'plastic', 'bio'];
const MONTH_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;
type Panel =
  | 'bins'
  | 'list'
  | 'import'
  | 'icsUrl'
  | 'choose'
  | { bin: WasteBin; isNew: boolean }
  | { shift: WasteCollection }
  | { rows: WasteImportRow[]; subscribeUrl?: string }
  | null;

function formatIcsHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export function WasteModule() {
  const { state, bins, upsertBin, removeBin, toggleActive, togglePutOut, addQuickSet } = useWaste();
  const { settings, update: updateSettings } = useWasteSettings();
  const { config, memberById } = useStore();
  const proxy = useMemo(() => proxyOf(config.settings), [config.settings]);
  const today = useToday();
  const todayKey = dayKey(today);
  const fileRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useSessionTab<'upcoming' | 'month'>('waste', 'upcoming');
  const [monthOffset, setMonthOffset] = useSessionState('waste:monthOffset', 0);
  const [selected, setSelected] = useSessionState('waste:selected', '');
  const [panel, setPanel] = useState<Panel>(null);
  const [syncingIcs, setSyncingIcs] = useState(false);
  const [notice, setNotice] = useState<{ message: string; undo?: WasteMove; undoSkip?: WasteSkip; error?: boolean } | null>(null);
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const bgSyncDoneRef = useRef<string | null>(null);
  const days = useMemo(() => wasteDays(state, today), [state, today]);
  const index = Math.max(
    0,
    days.findIndex((d) => d.date === selected),
  );
  const select = useCallback((i: number) => setSelected(i === 0 ? '' : (days[i]?.date ?? '')), [days, setSelected]);
  const listProps = { days, index, today, select };
  const close = () => setPanel(null);
  const returnToBin = useRef<string | null>(null);
  const manage = () => setPanel('bins');
  useEffect(() => {
    if (panel !== 'bins' || !returnToBin.current) return;
    const row = Array.from(portal?.parentElement?.querySelectorAll<HTMLElement>('[data-bin-id]') ?? []).find(
      (el) => el.dataset.binId === returnToBin.current,
    );
    if (row) {
      row.scrollIntoView({ block: 'nearest' });
      row.querySelector<HTMLButtonElement>('.waste-bin-foot button:last-child')?.focus({ preventScroll: true });
      returnToBin.current = null;
    }
  }, [panel, portal]);
  const add = () => setPanel({ bin: newWasteBin('residual', today), isNew: true });
  const openFile = () => fileRef.current?.click();
  const empty = !bins.length ? 'waste.widgetEmpty' : bins.some((b) => b.active) ? 'waste.noneUpcoming' : 'waste.paused';

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.undo || notice.undoSkip ? 7000 : 3600);
    return () => clearTimeout(timer);
  }, [notice]);

  // Quiet background sync for a configured municipal ICS subscription (at most every 12 hours).
  useEffect(() => {
    const url = settings.icsUrl;
    if (!url || bgSyncDoneRef.current === url) return;
    if (settings.icsLastSyncedAt && Date.now() - settings.icsLastSyncedAt < WASTE_ICS_SYNC_INTERVAL_MS) return;
    bgSyncDoneRef.current = url;
    let cancelled = false;
    fetchIcs(proxy, url, false)
      .then((text) => {
        if (cancelled) return;
        const res = syncWasteFromIcs(text, wasteStore.get(), today);
        updateSettings({ icsLastSyncedAt: Date.now() });
        if (res.applied && res.datesImported > 0) {
          setNotice({
            message: t('waste.icsSubUpdated', {
              dates: t('waste.datesCount', { n: res.datesImported }),
              bins: t('waste.binCount', { n: res.binsUpdated }),
            }),
          });
        }
      })
      .catch(() => {
        /* Offline or proxy unavailable: keep existing local dates silently */
      });
    return () => {
      cancelled = true;
    };
  }, [proxy, settings.icsLastSyncedAt, settings.icsUrl, today, updateSettings]);

  const refreshIcsSubscription = async () => {
    const url = settings.icsUrl;
    if (!url || syncingIcs) return;
    setSyncingIcs(true);
    try {
      const text = await fetchIcs(proxy, url, true);
      if (wasteSettingsStore.get().icsUrl !== url) return;
      const res = syncWasteFromIcs(text, wasteStore.get(), today, 'manual');
      if (!res.rows.length) {
        setNotice({ message: t('waste.icsEmpty'), error: true });
        return;
      }
      if (res.needsReview) {
        setPanel((current) => (current === 'bins' ? { rows: res.rows, subscribeUrl: url } : current));
        return;
      }
      updateSettings({ icsLastSyncedAt: Date.now() });
      if (res.applied && res.datesImported > 0) {
        setNotice({
          message: t('waste.icsSubUpdated', {
            dates: t('waste.datesCount', { n: res.datesImported }),
            bins: t('waste.binCount', { n: res.binsUpdated }),
          }),
        });
        playSound('eventSaved');
        haptic('tap');
      } else {
        setNotice({ message: t('waste.icsSubUpToDate') });
      }
    } catch (e) {
      setNotice({ message: e instanceof Error && e.message ? e.message : t('waste.icsError'), error: true });
    } finally {
      setSyncingIcs(false);
    }
  };
  useEffect(
    () =>
      onWasteRequest((view: WasteDestination) => {
        setTab(view === 'month' ? 'month' : 'upcoming');
        setMonthOffset(0);
        setSelected('');
        if (view === 'shift') {
          const list = days[0]?.list;
          setPanel(!list ? null : list.length === 1 ? { shift: list[0] } : 'choose');
        } else setPanel(view === 'upcoming' || view === 'month' ? null : view);
      }),
    [days, setMonthOffset, setSelected, setTab],
  );

  function saveMove(move: WasteMove, undo = false) {
    const next = moveWaste(wasteStore.get(), move);
    close();
    if (!next) {
      setNotice({ message: t('waste.moveConflict'), error: true });
      return;
    }
    wasteStore.set(next);
    setSelected(move.to);
    setNotice({
      message: t('waste.moved', { date: fmt(parseYmd(move.to), { weekday: 'short', day: 'numeric', month: 'long' }) }),
      undo: undo ? undefined : { ...move, from: move.to, to: move.from },
    });
    playSound('eventSaved');
    haptic('tap');
  }
  function saveSkip(skip: WasteSkip) {
    const next = skipWaste(wasteStore.get(), skip);
    close();
    if (!next) {
      setNotice({ message: t('waste.moveConflict'), error: true });
      return;
    }
    wasteStore.set(next);
    setNotice({
      message: t('waste.skippedDate', { date: fmt(parseYmd(skip.from), { weekday: 'short', day: 'numeric', month: 'long' }) }),
      undoSkip: skip,
    });
    playSound('shopPop');
    haptic('tap');
  }
  function undoSkip(skip: WasteSkip) {
    const next = restoreSkippedWaste(wasteStore.get(), skip);
    if (!next) return;
    wasteStore.set(next);
    setSelected(skip.from);
    setNotice(null);
    playSound('eventSaved');
    haptic('tap');
  }
  const onIcsFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rows = previewWasteImport(await file.text(), bins, today);
      if (rows.length) setPanel({ rows });
      else setNotice({ message: t('waste.icsEmpty'), error: true });
    } catch {
      setNotice({ message: t('waste.icsError'), error: true });
    }
  };
  const binNext = useMemo(
    () => (panel === 'bins' ? bins.map((b) => nextCollectionForBin(state, b.id, today)) : []),
    [bins, panel, state, today],
  );
  // Month grid data
  const monthDate = useMemo(() => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1), [today, monthOffset]);
  const monthCells = useMemo(() => {
    if (tab !== 'month') return [];
    const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1);
    const gridStart = startOfWeek(first, 1);
    const gridEnd = addDays(gridStart, 42);
    const cols = collectionsInRange(state, { start: gridStart, end: gridEnd });
    const byDay = new Map<string, WasteCollection[]>();
    for (const c of cols) {
      const list = byDay.get(c.date);
      if (list) list.push(c);
      else byDay.set(c.date, [c]);
    }
    return Array.from({ length: 42 }, (_, i) => {
      const date = addDays(gridStart, i);
      const ymd = dayKey(date);
      return {
        date,
        ymd,
        inMonth: date.getMonth() === monthDate.getMonth(),
        isToday: ymd === todayKey,
        collections: byDay.get(ymd) ?? [],
      };
    });
  }, [monthDate, state, todayKey, tab]);

  return (
    <div className="waste-mod">
      <input hidden ref={fileRef} type="file" accept=".ics,text/calendar" onChange={onIcsFile} />
      <WappToolbar<'upcoming' | 'month'>
        tabs={
          bins.length
            ? [
                { id: 'upcoming', label: t('waste.tabUpcoming') },
                { id: 'month', label: t('waste.tabMonth') },
              ]
            : []
        }
        value={tab}
        onChange={setTab}
        ariaLabel={t('titles.waste')}
        search={
          bins.length ? (
            <button className="btn waste-manage" type="button" aria-label={t('waste.tabBins')} onClick={manage}>
              <span>{t('waste.tabBins')}</span>
              <span>{t('waste.binsShort')}</span>
            </button>
          ) : undefined
        }
        primary={bins.length ? undefined : { label: t('waste.addBtn'), onClick: add }}
      />
      {notice && (
        <OverlayToast
          portalTarget={portal}
          tone={notice.error ? 'warn' : 'ok'}
          onClose={() => setNotice(null)}
          action={
            (notice.undo || notice.undoSkip) && (
              <button
                className="btn"
                type="button"
                onClick={() => {
                  if (notice.undo) saveMove(notice.undo, true);
                  else if (notice.undoSkip) undoSkip(notice.undoSkip);
                }}
              >
                {t('common.undo')}
              </button>
            )
          }
        >
          {notice.message}
        </OverlayToast>
      )}
      {!bins.length ? (
        <div className="waste-scroll">
          <div className="waste-empty">
            <div className="waste-empty-bins" aria-hidden>
              {QUICK_SET.map((k) => (
                <WasteBinSvg key={k} color={WASTE_PRESETS[k].color} kind={k} size={62} />
              ))}
            </div>
            <h3>{t('waste.emptyTitle')}</h3>
            <p className="muted">{t('waste.emptyHint')}</p>
            <div className="waste-empty-actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  addQuickSet(QUICK_SET, today);
                  playSound('eventSaved');
                  haptic('tap');
                }}
              >
                {t('waste.quickStartBtn')}
              </button>
              <button type="button" className="btn" onClick={openFile}>
                {t('waste.importIcsBtn')}
              </button>
              <button type="button" className="btn" onClick={() => setPanel('icsUrl')}>
                {t('waste.icsSubBtn')}
              </button>
            </div>
          </div>
        </div>
      ) : tab === 'month' ? (
        <div className="waste-scroll">
          <div className="waste-month-wrap">
            <div className="waste-month-head">
              <button type="button" className="icon-btn" aria-label={t('common.back')} onClick={() => setMonthOffset((n) => n - 1)}>
                ‹
              </button>
              <h3>{fmt(monthDate, { month: 'long', year: 'numeric' })}</h3>
              <button type="button" className="icon-btn" aria-label={t('common.forward')} onClick={() => setMonthOffset((n) => n + 1)}>
                ›
              </button>
              {monthOffset !== 0 && (
                <button type="button" className="btn small" onClick={() => setMonthOffset(0)}>
                  {t('common.today')}
                </button>
              )}
            </div>

            <div className="waste-month-grid">
              {MONTH_WEEKDAYS.map((d) => (
                <div key={d} className="waste-month-wd">
                  {t(`meds.weekdays.d${d}`)}
                </div>
              ))}
              {monthCells.map((cell) => (
                <div
                  key={cell.ymd}
                  className={`waste-month-cell ${cell.inMonth ? '' : 'out'} ${cell.isToday ? 'today' : ''} ${
                    cell.collections.length > 0 ? 'has-bins' : ''
                  }`}
                >
                  <span className="waste-month-num">{cell.date.getDate()}</span>
                  {cell.collections.length > 0 && (
                    <div className="waste-month-dots">
                      {cell.collections.map((c) => (
                        <span
                          key={`${c.bin.id}:${c.date}`}
                          className="waste-month-pill"
                          style={{ '--bin-c': c.bin.color } as CSSProperties}
                          title={c.bin.name}
                        >
                          <i />
                          <span>{c.bin.name}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : !days.length ? (
        <div className="waste-scroll">
          <p className="waste-none muted">{t(empty)}</p>
        </div>
      ) : (
        <div className="waste-focus">
          <WasteCarousel
            {...listProps}
            assign={settings.assignMembers}
            openList={() => setPanel('list')}
            shift={(col) => setPanel({ shift: col })}
            toggle={(c) => {
              const out = togglePutOut(c.bin.id, c.date);
              playSound(out ? 'todoDone' : 'shopPop');
              haptic('tap');
            }}
          />
          <aside className="waste-rail">
            <h3>{t('waste.datesTitle')}</h3>
            <WasteList {...listProps} />
          </aside>
        </div>
      )}
      {panel === 'list' && (
        <WasteDialog title={t('waste.allDates')} close={close}>
          {days.length ? (
            <WasteList
              {...listProps}
              select={(i) => {
                select(i);
                close();
              }}
            />
          ) : (
            <p>{t(empty)}</p>
          )}
        </WasteDialog>
      )}
      {panel === 'choose' && (
        <WasteDialog title={t('waste.shift')} close={close}>
          <div className="event-editor-body">
            {days[0]?.list.map((c) => (
              <button key={c.bin.id} className="btn" type="button" onClick={() => setPanel({ shift: c })}>
                {c.bin.name}
              </button>
            ))}
          </div>
        </WasteDialog>
      )}
      {panel && typeof panel === 'object' && 'shift' in panel && (
        <ShiftDialog col={panel.shift} state={state} today={today} close={close} save={saveMove} onSkip={saveSkip} />
      )}
      {panel && typeof panel === 'object' && 'rows' in panel && (
        <ImportDialog
          initial={panel.rows}
          state={state}
          close={bins.length ? manage : close}
          done={(message) => {
            if (panel.subscribeUrl) {
              updateSettings({ icsUrl: panel.subscribeUrl, icsLastSyncedAt: Date.now() });
              bgSyncDoneRef.current = panel.subscribeUrl;
            }
            close();
            setSelected('');
            setTab('upcoming');
            setNotice({ message });
            playSound('eventSaved');
            haptic('tap');
          }}
        />
      )}
      {panel === 'icsUrl' && (
        <IcsSubscriptionDialog
          currentUrl={settings.icsUrl}
          proxy={proxy}
          bins={bins}
          today={today}
          back={bins.length > 0}
          close={bins.length ? manage : close}
          onLoaded={(url, rows) => {
            const plan = planWasteImport(state, rows);
            if (!plan.blocked && plan.datesImported === 0) {
              updateSettings({ icsUrl: url, icsLastSyncedAt: Date.now() });
              bgSyncDoneRef.current = url;
              setPanel(bins.length ? 'bins' : null);
              setNotice({ message: t('waste.icsSubSaved') });
              playSound('eventSaved');
              haptic('tap');
            } else {
              setPanel({ rows, subscribeUrl: url });
            }
          }}
          onDisconnect={() => {
            updateSettings({ icsUrl: undefined, icsLastSyncedAt: undefined });
            bgSyncDoneRef.current = null;
            setPanel(bins.length ? 'bins' : null);
            setNotice({ message: t('waste.icsSubDisconnected') });
            haptic('tap');
          }}
        />
      )}
      {(panel === 'bins' || panel === 'import') && (
        <WasteDialog title={t(panel === 'bins' ? 'waste.tabBins' : 'waste.importIcsBtn')} close={close} wide={panel === 'bins'}>
          <div className="waste-manage-actions" ref={setPortal}>
            <button className="btn" type="button" onClick={openFile}>
              {t('waste.importIcsBtn')}
            </button>
            <button className="btn" type="button" onClick={() => setPanel('icsUrl')}>
              {t('waste.icsSubBtn')}
            </button>
            {panel === 'bins' && (
              <button className="btn primary" type="button" onClick={add}>
                {t('waste.addBtn')}
              </button>
            )}
          </div>
          {panel === 'bins' ? (
            <div className="event-editor-body">
              {settings.icsUrl && (
                <div className="waste-ics-banner">
                  <div className="waste-ics-meta">
                    <strong>{t('waste.icsSubActive', { host: formatIcsHost(settings.icsUrl) })}</strong>
                    {settings.icsLastSyncedAt && (
                      <span className="muted small">
                        {t('waste.icsSubLastSync', {
                          time: fmt(new Date(settings.icsLastSyncedAt), {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          }),
                        })}
                      </span>
                    )}
                  </div>
                  <div className="waste-ics-acts">
                    <button type="button" className="btn small" disabled={syncingIcs} onClick={() => void refreshIcsSubscription()}>
                      {syncingIcs ? t('waste.icsSubLoading') : t('waste.icsSubRefresh')}
                    </button>
                  </div>
                </div>
              )}
              <div className="waste-bins-grid">
                {bins.map((bin, i) => {
                  const next = binNext[i];
                  const member = settings.assignMembers && bin.memberId ? memberById.get(bin.memberId) : undefined;
                  return (
                    <article key={bin.id} data-bin-id={bin.id} className={`waste-bin-card ${bin.active ? '' : 'paused'}`}>
                      <div className="waste-bin-head">
                        <WasteBinSvg color={bin.color} bodyColor={wasteBinBodyColor(bin)} kind={bin.kind} emblem={bin.emblem} size={54} />
                        <div className="waste-bin-title">
                          <strong>{bin.name}</strong>
                          <span className="waste-rhythm-chip">{scheduleSummary(bin)}</span>
                        </div>
                        {member && <Avatar member={member} size={30} ring={false} />}
                      </div>

                      <div className="waste-bin-next">
                        <span className="muted small">{t('waste.nextCollection')}</span>
                        <strong>
                          {next
                            ? `${fmt(parseYmd(next.date), { weekday: 'short', day: 'numeric', month: 'short' })} · ${wasteCountdown(today, next.date)}`
                            : '–'}
                        </strong>
                      </div>

                      <div className="waste-bin-foot">
                        <button type="button" className="btn small" onClick={() => toggleActive(bin.id)}>
                          {bin.active ? t('meds.pause') : t('meds.resume')}
                        </button>
                        <button type="button" className="btn small" onClick={() => setPanel({ bin, isNew: false })}>
                          {t('common.edit')}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <p>{t('waste.fileHint')}</p>
          )}
        </WasteDialog>
      )}
      {panel && typeof panel === 'object' && 'bin' in panel && (
        <WasteEditor
          initial={panel.bin}
          isNew={panel.isNew}
          assignMembers={settings.assignMembers}
          onClose={() => {
            returnToBin.current = panel.isNew ? null : panel.bin.id;
            if (bins.length) manage();
            else close();
          }}
          onSave={(b) => {
            upsertBin(b);
            returnToBin.current = b.id;
            playSound('eventSaved');
            haptic('hit');
            manage();
          }}
          onDelete={
            panel.isNew
              ? undefined
              : () => {
                  removeBin(panel.bin.id);
                  playSound('shopPop');
                  if (bins.length === 1) {
                    close();
                    setTab('upcoming');
                  } else manage();
                }
          }
        />
      )}
    </div>
  );
}
