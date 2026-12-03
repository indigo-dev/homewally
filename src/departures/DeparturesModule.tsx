import { useMemo, useState, type CSSProperties } from 'react';
import { AvatarStack } from '../components/Avatar';
import { t } from '../i18n';
import { useMinute } from '../lib/clock';
import { fmtTime } from '../lib/dates';
import {
  PRODUCT_META,
  evaluateWalkStatus,
  filterDeparturesForStop,
  useDeparturesStore,
  useLiveDepartures,
  type DepartureStop,
} from '../lib/departures';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member } from '../types';
import { StopEditor } from './StopEditor';
import './departures.css';

export function DeparturesModule() {
  const { stops, upsertStop, removeStop } = useDeparturesStore();
  const { memberById, selectedIds } = useStore();
  const now = useMinute();
  const [editing, setEditing] = useState<{ stop?: DepartureStop; isNew: boolean } | null>(null);

  const visibleStops = useMemo(
    () => (selectedIds.size === 0 ? stops : stops.filter((s) => s.memberIds.some((id) => selectedIds.has(id)))),
    [stops, selectedIds],
  );

  const { byStop, loading, error, updatedAt, refresh } = useLiveDepartures(visibleStops);

  return (
    <div className="dep-mod">
      <div className="dep-toolbar">
        <span className="dep-live-pill">
          <i className={loading ? 'pulse' : ''} />
          {updatedAt ? t('departures.updatedAt', { time: fmtTime(updatedAt) }) : t('departures.liveLabel')}
        </span>

        <div style={{ flex: 1 }} />

        {visibleStops.length > 0 && (
          <button
            type="button"
            className="btn"
            disabled={loading}
            onClick={() => {
              haptic('tap');
              void refresh(true);
            }}
          >
            ⟳ {t('common.refresh')}
          </button>
        )}
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            haptic('tap');
            setEditing({ isNew: true });
          }}
        >
          {t('departures.addStopBtn')}
        </button>
      </div>

      {error && (
        <div className="dep-error-banner" role="alert">
          ⚠️ {t('departures.offlineHint')}
        </div>
      )}

      <div className="dep-scroll">
        {stops.length === 0 ? (
          <div className="dep-empty">
            <div className="dep-empty-orb" aria-hidden>
              🚆
            </div>
            <h3>{t('departures.emptyTitle')}</h3>
            <p className="muted">{t('departures.emptyHint')}</p>
            <button type="button" className="btn primary" onClick={() => setEditing({ isNew: true })}>
              🔍 {t('departures.addStopBtn')}
            </button>
          </div>
        ) : visibleStops.length === 0 ? (
          <p className="muted dep-none">{t('departures.noneForMember')}</p>
        ) : (
          <div className="dep-boards-grid">
            {visibleStops.map((stop) => {
              const raw = byStop[stop.id] ?? [];
              const filtered = filterDeparturesForStop(raw, stop).slice(0, 10);
              const stopMembers = stop.memberIds.map((id) => memberById.get(id)).filter((m): m is Member => Boolean(m));

              return (
                <section key={stop.id} className="dep-board-card">
                  <header className="dep-board-head">
                    <div className="dep-board-title">
                      <h3>{stop.label || stop.name}</h3>
                      <div className="dep-board-sub">
                        {stop.label && <span className="muted small">{stop.name}</span>}
                        <span className="dep-walk-pill">🚶 {t('departures.walkShort', { n: stop.walkMin })}</span>
                      </div>
                    </div>
                    {stopMembers.length > 0 && <AvatarStack members={stopMembers} size={24} />}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t('common.edit')}
                      onClick={() => setEditing({ stop, isNew: false })}
                    >
                      ✎
                    </button>
                  </header>

                  {filtered.length === 0 ? (
                    <div className="dep-board-empty muted small">{loading ? t('common.loading') : t('departures.noDepartures')}</div>
                  ) : (
                    <div className="dep-rows">
                      {filtered.map((dep) => {
                        const { mins, status } = evaluateWalkStatus(dep, stop.walkMin, now);
                        const meta = PRODUCT_META[dep.product];
                        const effTime = fmtTime(new Date(dep.when));
                        return (
                          <div
                            key={`${dep.tripId}:${dep.plannedWhen}`}
                            className={`dep-row st-${status}`}
                            style={{ '--line-c': meta.color } as CSSProperties}
                          >
                            <span className="dep-line-badge">{dep.line}</span>

                            <div className="dep-row-main">
                              <div className="dep-dir-line">
                                <strong>{dep.direction}</strong>
                                {dep.platform && <span className="dep-plat">Gl. {dep.platform}</span>}
                              </div>
                              <div className="dep-meta-line">
                                <span className="dep-clock">{effTime}</span>
                                {dep.cancelled ? (
                                  <span className="dep-delay late">{t('departures.cancelled')}</span>
                                ) : dep.delayMin > 0 ? (
                                  <span className="dep-delay late">+{dep.delayMin}&apos;</span>
                                ) : (
                                  <span className="dep-delay ontime">{t('departures.onTime')}</span>
                                )}
                                {dep.remark && <span className="dep-remark">ℹ️ {dep.remark}</span>}
                              </div>
                            </div>

                            <div className="dep-cd">
                              {status === 'cancelled' ? (
                                <span className="dep-cd-badge cancelled">✕</span>
                              ) : status === 'goNow' ? (
                                <span className="dep-cd-badge go-now">🏃 {t('departures.goNow', { n: Math.max(0, mins) })}</span>
                              ) : status === 'missed' ? (
                                <span className="dep-cd-badge missed">{mins <= 0 ? t('departures.now') : `${mins} min`}</span>
                              ) : (
                                <span className="dep-cd-badge ok">{mins} min</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>

      {editing && (
        <StopEditor
          initial={editing.stop}
          isNew={editing.isNew}
          onSave={(s) => {
            upsertStop(s);
            playSound('eventSaved');
            haptic('tap');
            setEditing(null);
          }}
          onDelete={
            editing.isNew || !editing.stop
              ? undefined
              : () => {
                  removeStop(editing.stop!.id);
                  setEditing(null);
                }
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
