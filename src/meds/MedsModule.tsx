import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { addDays, dayKey, fmt, fmtTime } from '../lib/dates';
import { haptic } from '../lib/haptics';
import {
  MED_SLOTS,
  adherenceSummary,
  dueDosesForDay,
  lowStockMeds,
  medColorOf,
  medIconOf,
  medShoppingItemId,
  newMedication,
  slotTimeOf,
  useMeds,
  type MedSlot,
  type Medication,
} from '../lib/meds';
import { playSound } from '../lib/sounds';
import { addToShoppingSink, isItemOnShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { effectiveMiniAppMemberIds, useMiniApps } from '../modules/miniAppsStore';
import { MedEditor } from './MedEditor';
import { MedIcon } from './MedIcon';
import './meds.css';

type MedTab = 'today' | 'plan' | 'history';

const SLOT_META: Record<MedSlot, { icon: string; color: string }> = {
  morning: { icon: '🌅', color: '#f59e0b' },
  noon: { icon: '☀️', color: '#0ea5e9' },
  evening: { icon: '🌆', color: '#8b5cf6' },
  night: { icon: '🌙', color: '#6366f1' },
};

function stockRatio(med: Medication): number {
  if (!med.stock) return 1;
  const maxRef = Math.max(med.stock.lowThreshold * 4, 30, med.stock.remaining);
  return Math.max(0, Math.min(1, med.stock.remaining / maxRef));
}

export function MedsModule() {
  const { medications, logs, upsert, remove, toggleActive, toggleDose, logPrn, refill } = useMeds();
  const { memberById, selectedIds } = useStore();
  const miniApps = useMiniApps();
  const hasShopping = useHasShoppingSink();
  const today = useToday();
  const todayKey = dayKey(today);

  const [tab, setTab] = useState<MedTab>('today');
  const [editing, setEditing] = useState<{ med: Medication; isNew: boolean } | null>(null);
  const [shopAddedIds, setShopAddedIds] = useState<string[]>([]);

  const activeMemberIds = useMemo(() => effectiveMiniAppMemberIds(miniApps, 'meds', selectedIds), [miniApps, selectedIds]);
  const filteredMeds = useMemo(
    () => (activeMemberIds.size === 0 ? medications : medications.filter((m) => m.memberId && activeMemberIds.has(m.memberId))),
    [medications, activeMemberIds],
  );
  const defaultNewMemberId = activeMemberIds.size === 1 ? [...activeMemberIds][0] : undefined;

  const todayDoses = useMemo(() => dueDosesForDay(filteredMeds, logs, today), [filteredMeds, logs, today]);
  const prnMeds = useMemo(() => filteredMeds.filter((m) => m.active && m.schedule.kind === 'prn'), [filteredMeds]);
  const lowMeds = useMemo(() => lowStockMeds(filteredMeds), [filteredMeds]);
  const adherence = useMemo(() => adherenceSummary(filteredMeds, logs, today, 14), [filteredMeds, logs, today]);

  const takenToday = todayDoses.filter((d) => Boolean(d.log)).length;
  const totalToday = todayDoses.length;
  const todayPct = totalToday > 0 ? Math.round((takenToday / totalToday) * 100) : 100;
  const ringCircumference = 2 * Math.PI * 34;
  const ringOffset = ringCircumference * (1 - todayPct / 100);

  const bySlot = useMemo(() => {
    const map = new Map<MedSlot, typeof todayDoses>();
    for (const s of MED_SLOTS) {
      const list = todayDoses.filter((d) => d.slot === s);
      if (list.length) map.set(s, list);
    }
    return map;
  }, [todayDoses]);

  const historyDays = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = addDays(today, -i);
        const doses = dueDosesForDay(filteredMeds, logs, d);
        const taken = doses.filter((x) => Boolean(x.log)).length;
        const prnCount = logs.filter((l) => l.date === dayKey(d) && l.slot === 'prn' && filteredMeds.some((m) => m.id === l.medId)).length;
        return { date: d, total: doses.length, taken, prnCount };
      }),
    [filteredMeds, logs, today],
  );

  const putOnShopping = (med: Medication) => {
    if (!addToShoppingSink(medShoppingItemId(med.id), 1)) return;
    playSound('shopPop');
    haptic('tap');
    setShopAddedIds((cur) => (cur.includes(med.id) ? cur : [...cur, med.id]));
  };

  return (
    <div className="med-mod">
      <div className="med-toolbar">
        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'today'}
            className={tab === 'today' ? 'active' : ''}
            onClick={() => setTab('today')}
          >
            {t('meds.tabToday')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'plan'}
            className={tab === 'plan' ? 'active' : ''}
            onClick={() => setTab('plan')}
          >
            {t('meds.tabPlan')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            className={tab === 'history' ? 'active' : ''}
            onClick={() => setTab('history')}
          >
            {t('meds.tabHistory')}
          </button>
        </div>

        <div style={{ flex: 1 }} />
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            haptic('tap');
            setEditing({ med: newMedication(defaultNewMemberId), isNew: true });
          }}
        >
          {t('meds.addBtn')}
        </button>
      </div>

      <div className="med-scroll">
        {medications.length === 0 ? (
          <div className="med-empty">
            <div className="med-empty-orb" aria-hidden>
              💊
            </div>
            <h3>{t('meds.emptyTitle')}</h3>
            <p className="muted">{t('meds.emptyHint')}</p>
            <button type="button" className="btn primary" onClick={() => setEditing({ med: newMedication(), isNew: true })}>
              {t('meds.addBtn')}
            </button>
          </div>
        ) : (
          <>
            {/* Visual Health Cockpit Strip */}
            <div className="med-cockpit">
              <div className={`med-ring-card ${totalToday > 0 && takenToday === totalToday ? 'complete' : ''}`}>
                <svg className="med-ring" viewBox="0 0 84 84" aria-hidden>
                  <circle className="med-ring-bg" cx="42" cy="42" r="34" />
                  <circle
                    className="med-ring-fg"
                    cx="42"
                    cy="42"
                    r="34"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                  <text x="42" y="46" textAnchor="middle" className="med-ring-txt">
                    {totalToday > 0 ? `${takenToday}/${totalToday}` : '✓'}
                  </text>
                </svg>
                <div className="med-ring-meta">
                  <span className="med-kicker">{t('meds.tabToday')}</span>
                  <strong>
                    {totalToday === 0
                      ? t('meds.noneToday')
                      : takenToday === totalToday
                        ? t('meds.allTakenToday')
                        : t('meds.pendingCount', { n: totalToday - takenToday })}
                  </strong>
                  <span className="muted small">{fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                </div>
              </div>

              <div className="med-dots-card">
                <div className="med-dots-head">
                  <span className="med-kicker">{t('meds.adherenceTitle')}</span>
                  <strong className="med-dots-pct">{adherence.pct} %</strong>
                </div>
                <div className="med-dots-strip" aria-hidden>
                  {[...historyDays].reverse().map((d) => {
                    const state = d.total === 0 ? 'empty' : d.taken >= d.total ? 'ok' : d.taken > 0 ? 'part' : 'miss';
                    return (
                      <div
                        key={dayKey(d.date)}
                        className={`med-dot-col ${state}`}
                        title={`${fmt(d.date, { day: 'numeric', month: 'short' })}: ${d.taken}/${d.total}`}
                      >
                        <i />
                        <span>{fmt(d.date, { weekday: 'narrow' })}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {lowMeds.length > 0 && (
              <div className="med-low-banner" role="status">
                <div className="med-low-title">⚠️ {t('meds.lowStockBanner', { n: lowMeds.length })}</div>
                <div className="med-low-items">
                  {lowMeds.map((m) => {
                    const onList = shopAddedIds.includes(m.id) || isItemOnShoppingSink(medShoppingItemId(m.id));
                    const mMember = m.memberId ? memberById.get(m.memberId) : undefined;
                    return (
                      <div key={m.id} className="med-low-row">
                        <span className="med-low-name">
                          <span className="med-low-badge">
                            <MedIcon icon={medIconOf(m)} color={medColorOf(m)} design={m.pillDesign} size={22} />
                          </span>
                          {mMember && <Avatar member={mMember} size={22} ring={false} />}
                          <strong>{m.name}</strong>
                          <span className="med-low-rem">{t('meds.remainingCount', { n: m.stock!.remaining })}</span>
                        </span>
                        <div className="med-low-actions">
                          {hasShopping && (
                            <button type="button" className="btn small" disabled={onList} onClick={() => putOnShopping(m)}>
                              {onList ? `✓ ${t('meds.onShoppingList')}` : `🛒 ${t('meds.addToShopping')}`}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn small"
                            onClick={() => {
                              refill(m.id, 30);
                              playSound('eventSaved');
                            }}
                          >
                            +30
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'today' && (
              <div className="med-today">
                {[...bySlot.entries()].map(([slot, list]) => {
                  const meta = SLOT_META[slot];
                  const slotTaken = list.filter((x) => Boolean(x.log)).length;
                  return (
                    <section key={slot} className="med-slot-sec" style={{ '--slot-c': meta.color } as CSSProperties}>
                      <header className="med-slot-head">
                        <span className="med-slot-orb" aria-hidden>
                          {meta.icon}
                        </span>
                        <h3>{t(`meds.slots.${slot}`)}</h3>
                        <span className={`med-slot-pill ${slotTaken === list.length ? 'done' : ''}`}>
                          {slotTaken}/{list.length}
                        </span>
                      </header>
                      <div className="med-dose-list">
                        {list.map(({ med, time, log }) => {
                          const member = med.memberId ? memberById.get(med.memberId) : undefined;
                          const ratio = stockRatio(med);
                          const isLow = med.stock !== undefined && med.stock.remaining <= med.stock.lowThreshold;
                          return (
                            <button
                              key={`${med.id}:${slot}`}
                              type="button"
                              className={`med-dose-card ${log ? 'taken' : ''}`}
                              style={{ '--card-c': member?.color ?? meta.color } as CSSProperties}
                              aria-pressed={Boolean(log)}
                              onClick={() => {
                                const taken = toggleDose(med.id, todayKey, slot);
                                playSound(taken ? 'todoDone' : 'shopPop');
                                haptic('tap');
                              }}
                            >
                              <span className="med-card-accent" aria-hidden />
                              <span className={`med-check ${log ? 'on' : ''}`} aria-hidden>
                                {log ? '✓' : <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={28} />}
                              </span>
                              <div className="med-dose-info">
                                <div className="med-dose-top">
                                  <strong>{med.name}</strong>
                                  {med.dosage && <span className="med-dosage-pill">{med.dosage}</span>}
                                </div>
                                <div className="med-dose-sub muted">
                                  <span className="med-time-chip">🕒 {time}</span>
                                  {med.notes && <span>{med.notes}</span>}
                                </div>
                                {med.stock && (
                                  <div className={`med-mini-meter ${isLow ? 'low' : ''}`}>
                                    <span className="med-mini-track" aria-hidden>
                                      <i style={{ width: `${Math.round(ratio * 100)}%` }} />
                                    </span>
                                    <small>{med.stock.remaining}</small>
                                  </div>
                                )}
                              </div>
                              <div className="med-dose-right">
                                {member && <Avatar member={member} size={28} ring={false} />}
                                {log && <span className="med-taken-at">✓ {fmtTime(new Date(log.takenAt))}</span>}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}

                {prnMeds.length > 0 && (
                  <section className="med-slot-sec" style={{ '--slot-c': '#10b981' } as CSSProperties}>
                    <header className="med-slot-head">
                      <span className="med-slot-orb" aria-hidden>
                        🩹
                      </span>
                      <h3>{t('meds.kindPrn')}</h3>
                    </header>
                    <div className="med-dose-list">
                      {prnMeds.map((med) => {
                        const todayLogs = logs.filter((l) => l.medId === med.id && l.date === todayKey && l.slot === 'prn');
                        const lastLog = todayLogs[todayLogs.length - 1];
                        const member = med.memberId ? memberById.get(med.memberId) : undefined;
                        return (
                          <div
                            key={med.id}
                            className="med-dose-card prn"
                            style={{ '--card-c': member?.color ?? '#10b981' } as CSSProperties}
                          >
                            <span className="med-card-accent" aria-hidden />
                            <span className="med-check prn-orb" aria-hidden>
                              <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={28} />
                            </span>
                            <div className="med-dose-info">
                              <div className="med-dose-top">
                                <strong>{med.name}</strong>
                                {med.dosage && <span className="med-dosage-pill">{med.dosage}</span>}
                              </div>
                              <div className="med-dose-sub muted">
                                {lastLog
                                  ? t('meds.prnLastTaken', { time: fmtTime(new Date(lastLog.takenAt)), n: todayLogs.length })
                                  : med.notes || t('meds.prnNoneToday')}
                              </div>
                            </div>
                            <div className="med-dose-right">
                              {member && <Avatar member={member} size={26} ring={false} />}
                              <button
                                type="button"
                                className="btn small primary"
                                onClick={() => {
                                  logPrn(med.id, todayKey);
                                  playSound('todoDone');
                                  haptic('tap');
                                }}
                              >
                                {t('meds.takeNow')}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {bySlot.size === 0 && prnMeds.length === 0 && <p className="muted med-none">{t('meds.noneToday')}</p>}
              </div>
            )}

            {tab === 'plan' &&
              (filteredMeds.length === 0 ? (
                <div className="med-empty">
                  <div className="med-empty-orb" aria-hidden>
                    💊
                  </div>
                  <h3>{t('meds.emptyTitle')}</h3>
                  <p className="muted">{t('meds.emptyHint')}</p>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => setEditing({ med: newMedication(defaultNewMemberId), isNew: true })}
                  >
                    {t('meds.addBtn')}
                  </button>
                </div>
              ) : (
                <div className="med-plan-grid">
                  {filteredMeds.map((med) => {
                    const member = med.memberId ? memberById.get(med.memberId) : undefined;
                    const low = med.stock !== undefined && med.stock.remaining <= med.stock.lowThreshold;
                    const ratio = stockRatio(med);
                    const onList = shopAddedIds.includes(med.id) || isItemOnShoppingSink(medShoppingItemId(med.id));
                    return (
                      <article
                        key={med.id}
                        className={`med-plan-card ${med.active ? '' : 'paused'}`}
                        style={{ '--card-c': member?.color ?? 'var(--accent)' } as CSSProperties}
                      >
                        <div className="med-plan-head">
                          <span className="med-plan-orb" style={{ '--med-c': medColorOf(med) } as CSSProperties} aria-hidden>
                            <MedIcon icon={medIconOf(med)} color={medColorOf(med)} design={med.pillDesign} size={32} />
                          </span>
                          <div className="med-plan-title">
                            <strong>{med.name}</strong>
                            {med.dosage && <span className="med-dosage-pill">{med.dosage}</span>}
                          </div>
                          {member && <Avatar member={member} size={30} ring={false} />}
                        </div>

                        <div className="med-plan-slots">
                          {med.schedule.kind === 'prn' ? (
                            <span className="med-slot-tag">🩹 {t('meds.kindPrn')}</span>
                          ) : (
                            med.schedule.slots.map((s) => (
                              <span key={s} className="med-slot-tag" style={{ '--slot-c': SLOT_META[s].color } as CSSProperties}>
                                {SLOT_META[s].icon} {slotTimeOf(med, s)}
                              </span>
                            ))
                          )}
                        </div>

                        {med.stock && (
                          <div className={`med-stock-panel ${low ? 'low' : ''}`}>
                            <div className="med-stock-top">
                              <span>📦 {t('meds.remainingCount', { n: med.stock.remaining })}</span>
                              <div className="med-low-actions">
                                {hasShopping && (
                                  <button type="button" className="btn small" disabled={onList} onClick={() => putOnShopping(med)}>
                                    {onList ? '✓ 🛒' : '🛒'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn small"
                                  onClick={() => {
                                    refill(med.id, 10);
                                    playSound('eventSaved');
                                  }}
                                >
                                  +10
                                </button>
                                <button
                                  type="button"
                                  className="btn small"
                                  onClick={() => {
                                    refill(med.id, 30);
                                    playSound('eventSaved');
                                  }}
                                >
                                  +30
                                </button>
                              </div>
                            </div>
                            <span className="med-stock-bar" aria-hidden>
                              <i style={{ width: `${Math.round(ratio * 100)}%` }} />
                            </span>
                          </div>
                        )}

                        <div className="med-plan-foot">
                          <button type="button" className="btn small" onClick={() => toggleActive(med.id)}>
                            {med.active ? t('meds.pause') : t('meds.resume')}
                          </button>
                          <button type="button" className="btn small" onClick={() => setEditing({ med, isNew: false })}>
                            {t('common.edit')}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ))}

            {tab === 'history' && (
              <div className="med-history">
                <div className="med-hist-list">
                  {historyDays.map((row) => {
                    const complete = row.total > 0 && row.taken >= row.total;
                    const pct = row.total > 0 ? Math.round((row.taken / row.total) * 100) : 0;
                    return (
                      <div key={dayKey(row.date)} className={`med-hist-row ${complete ? 'ok' : ''}`}>
                        <span className="med-hist-day">{fmt(row.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                        <span className="med-hist-bar" aria-hidden>
                          <i style={{ width: `${pct}%` }} />
                        </span>
                        <span className="med-hist-val">
                          {row.total > 0 ? `${row.taken}/${row.total}` : '–'}
                          {row.prnCount > 0 && ` (+${row.prnCount})`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {editing && (
        <MedEditor
          initial={editing.med}
          isNew={editing.isNew}
          onSave={(m) => {
            upsert(m);
            playSound('eventSaved');
            setEditing(null);
          }}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  remove(editing.med.id);
                  setEditing(null);
                }
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
