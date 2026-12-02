import { useMemo, useState } from 'react';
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
  medShoppingItemId,
  newMedication,
  useMeds,
  type MedSlot,
  type Medication,
} from '../lib/meds';
import { playSound } from '../lib/sounds';
import { addToShoppingSink, isItemOnShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import { MedEditor } from './MedEditor';
import './meds.css';

type MedTab = 'today' | 'plan' | 'history';

const SLOT_ICON: Record<MedSlot, string> = {
  morning: '🌅',
  noon: '☀️',
  evening: '🌆',
  night: '🌙',
};

export function MedsModule() {
  const { medications, logs, upsert, remove, toggleActive, toggleDose, logPrn, refill } = useMeds();
  const { members, memberById } = useStore();
  const hasShopping = useHasShoppingSink();
  const today = useToday();
  const todayKey = dayKey(today);

  const [tab, setTab] = useState<MedTab>('today');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [editing, setEditing] = useState<{ med: Medication; isNew: boolean } | null>(null);
  const [shopAddedIds, setShopAddedIds] = useState<string[]>([]);

  const filteredMeds = useMemo(
    () => (memberFilter === 'all' ? medications : medications.filter((m) => m.memberId === memberFilter)),
    [medications, memberFilter],
  );

  const todayDoses = useMemo(() => dueDosesForDay(filteredMeds, logs, today), [filteredMeds, logs, today]);
  const prnMeds = useMemo(() => filteredMeds.filter((m) => m.active && m.schedule.kind === 'prn'), [filteredMeds]);
  const lowMeds = useMemo(() => lowStockMeds(filteredMeds), [filteredMeds]);
  const adherence = useMemo(() => adherenceSummary(filteredMeds, logs, today, 14), [filteredMeds, logs, today]);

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

  const usedMemberIds = useMemo(() => new Set(medications.map((m) => m.memberId).filter(Boolean)), [medications]);
  const filterMembers = useMemo(() => members.filter((m) => usedMemberIds.has(m.id)), [members, usedMemberIds]);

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

        {filterMembers.length > 1 && (
          <div className="med-member-filter">
            <button type="button" className={`chip ${memberFilter === 'all' ? 'on' : ''}`} onClick={() => setMemberFilter('all')}>
              {t('common.all')}
            </button>
            {filterMembers.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`chip ${memberFilter === m.id ? 'on' : ''}`}
                onClick={() => setMemberFilter(m.id)}
              >
                <Avatar member={m} size={20} ring={false} />
                {m.name}
              </button>
            ))}
          </div>
        )}

        <div style={{ flex: 1 }} />
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            haptic('tap');
            setEditing({ med: newMedication(memberFilter === 'all' ? undefined : memberFilter), isNew: true });
          }}
        >
          {t('meds.addBtn')}
        </button>
      </div>

      <div className="med-scroll">
        {medications.length === 0 ? (
          <div className="med-empty">
            <span className="med-empty-icon" aria-hidden>
              💊
            </span>
            <h3>{t('meds.emptyTitle')}</h3>
            <p className="muted">{t('meds.emptyHint')}</p>
            <button type="button" className="btn primary" onClick={() => setEditing({ med: newMedication(), isNew: true })}>
              {t('meds.addBtn')}
            </button>
          </div>
        ) : (
          <>
            {lowMeds.length > 0 && (
              <div className="med-low-banner" role="status">
                <div className="med-low-title">⚠️ {t('meds.lowStockBanner', { n: lowMeds.length })}</div>
                <div className="med-low-items">
                  {lowMeds.map((m) => {
                    const onList = shopAddedIds.includes(m.id) || isItemOnShoppingSink(medShoppingItemId(m.id));
                    return (
                      <div key={m.id} className="med-low-row">
                        <span>
                          <strong>{m.name}</strong> · {t('meds.remainingCount', { n: m.stock!.remaining })}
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
                {[...bySlot.entries()].map(([slot, list]) => (
                  <section key={slot} className="med-slot-sec">
                    <h3 className="med-slot-head">
                      <span aria-hidden>{SLOT_ICON[slot]}</span>
                      <span>{t(`meds.slots.${slot}`)}</span>
                    </h3>
                    <div className="med-dose-list">
                      {list.map(({ med, time, log }) => {
                        const member = med.memberId ? memberById.get(med.memberId) : undefined;
                        return (
                          <button
                            key={`${med.id}:${slot}`}
                            type="button"
                            className={`med-dose-card ${log ? 'taken' : ''}`}
                            aria-pressed={Boolean(log)}
                            onClick={() => {
                              const taken = toggleDose(med.id, todayKey, slot);
                              playSound(taken ? 'todoDone' : 'shopPop');
                              haptic('tap');
                            }}
                          >
                            <span className={`med-check ${log ? 'on' : ''}`} aria-hidden>
                              {log ? '✓' : ''}
                            </span>
                            <div className="med-dose-info">
                              <div className="med-dose-top">
                                <strong>{med.name}</strong>
                                {med.dosage && <span className="med-dosage">{med.dosage}</span>}
                              </div>
                              <div className="med-dose-sub muted">
                                <span>{time}</span>
                                {med.notes && <span> · {med.notes}</span>}
                                {med.stock && <span> · {t('meds.remainingShort', { n: med.stock.remaining })}</span>}
                              </div>
                            </div>
                            {member && <Avatar member={member} size={26} ring={false} />}
                            {log && <span className="med-taken-at">{fmtTime(new Date(log.takenAt))}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {prnMeds.length > 0 && (
                  <section className="med-slot-sec">
                    <h3 className="med-slot-head">
                      <span aria-hidden>🩹</span>
                      <span>{t('meds.kindPrn')}</span>
                    </h3>
                    <div className="med-dose-list">
                      {prnMeds.map((med) => {
                        const todayLogs = logs.filter((l) => l.medId === med.id && l.date === todayKey && l.slot === 'prn');
                        const lastLog = todayLogs[todayLogs.length - 1];
                        const member = med.memberId ? memberById.get(med.memberId) : undefined;
                        return (
                          <div key={med.id} className="med-dose-card prn">
                            <div className="med-dose-info">
                              <div className="med-dose-top">
                                <strong>{med.name}</strong>
                                {med.dosage && <span className="med-dosage">{med.dosage}</span>}
                              </div>
                              <div className="med-dose-sub muted">
                                {lastLog
                                  ? t('meds.prnLastTaken', { time: fmtTime(new Date(lastLog.takenAt)), n: todayLogs.length })
                                  : med.notes || t('meds.prnNoneToday')}
                              </div>
                            </div>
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
                        );
                      })}
                    </div>
                  </section>
                )}

                {bySlot.size === 0 && prnMeds.length === 0 && <p className="muted med-none">{t('meds.noneToday')}</p>}
              </div>
            )}

            {tab === 'plan' && (
              <div className="med-plan-grid">
                {filteredMeds.map((med) => {
                  const member = med.memberId ? memberById.get(med.memberId) : undefined;
                  const low = med.stock !== undefined && med.stock.remaining <= med.stock.lowThreshold;
                  const onList = shopAddedIds.includes(med.id) || isItemOnShoppingSink(medShoppingItemId(med.id));
                  return (
                    <article key={med.id} className={`med-plan-card ${med.active ? '' : 'paused'}`}>
                      <div className="med-plan-head">
                        <div>
                          <strong>{med.name}</strong>
                          {med.dosage && <span className="med-dosage"> {med.dosage}</span>}
                          <div className="muted small">
                            {med.schedule.kind === 'prn'
                              ? t('meds.kindPrn')
                              : med.schedule.slots.map((s) => t(`meds.slots.${s}`)).join(' · ')}
                          </div>
                        </div>
                        {member && <Avatar member={member} size={28} ring={false} />}
                      </div>

                      {med.stock && (
                        <div className={`med-stock-line ${low ? 'low' : ''}`}>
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
                                refill(med.id, 30);
                                playSound('eventSaved');
                              }}
                            >
                              +30
                            </button>
                          </div>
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
            )}

            {tab === 'history' && (
              <div className="med-history">
                <div className="med-adherence-card">
                  <div className="med-adherence-pct">{adherence.pct} %</div>
                  <div>
                    <strong>{t('meds.adherenceTitle')}</strong>
                    <p className="muted small">{t('meds.adherenceSub', { taken: adherence.taken, total: adherence.scheduled })}</p>
                  </div>
                </div>
                <div className="med-hist-list">
                  {historyDays.map((row) => {
                    const complete = row.total > 0 && row.taken >= row.total;
                    return (
                      <div key={dayKey(row.date)} className={`med-hist-row ${complete ? 'ok' : ''}`}>
                        <span className="med-hist-day">{fmt(row.date, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                        <span className="med-hist-bar" aria-hidden>
                          <i style={{ width: row.total > 0 ? `${Math.round((row.taken / row.total) * 100)}%` : '0%' }} />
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
