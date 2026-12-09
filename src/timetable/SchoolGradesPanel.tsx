import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { subjectMap, subjectsFor } from '../lib/school';
import {
  GRADE_PILLS,
  REPORT_CARD_GRADES,
  computeMemberGrades,
  formatAverage,
  formatGrade,
  gradeColor,
  reportCardAverage,
  useSchoolExtras,
  type SchoolGradeKind,
  type SchoolReportCard,
} from '../lib/schoolExtras';
import { playSound } from '../lib/sounds';
import { useStore } from '../store';
import type { Member } from '../types';

/** Motivating sparkline chart showing report card averages + current running average (1.0 at top, 6.0 at bottom). */
function GradeTrendChart({ points }: { points: { label: string; avg: number; isCurrent?: boolean }[] }) {
  if (points.length < 2) return null;
  const W = 320;
  const H = 84;
  const padX = 28;
  const padY = 16;
  const minG = Math.max(1, Math.floor(Math.min(...points.map((p) => p.avg)) - 0.4));
  const maxG = Math.min(6, Math.ceil(Math.max(...points.map((p) => p.avg)) + 0.4));
  const span = Math.max(1, maxG - minG);

  const coords = points.map((pt, i) => {
    const x = padX + (i / (points.length - 1)) * (W - padX * 2);
    const y = padY + ((pt.avg - minG) / span) * (H - padY * 2);
    return { ...pt, x, y };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];
  const prev = coords[coords.length - 2];
  const improved = last.avg <= prev.avg;
  const stroke = improved ? 'var(--ok)' : '#f59e0b';

  return (
    <div className="sx-trend-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('schoolExtras.trendChartLabel')}>
        <path d={linePath} fill="none" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c, i) => (
          <g key={i}>
            <circle
              cx={c.x}
              cy={c.y}
              r={c.isCurrent ? 6 : 4.5}
              fill={c.isCurrent ? stroke : 'var(--sheet, var(--surface))'}
              stroke={stroke}
              strokeWidth="2.5"
            />
            <text x={c.x} y={c.y - 9} textAnchor="middle" className="sx-chart-val">
              {formatAverage(c.avg)}
            </text>
          </g>
        ))}
      </svg>
      <div className="sx-trend-labels">
        {points.map((p, i) => (
          <span key={i} className={p.isCurrent ? 'current' : ''}>
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SchoolGradesPanel({ kids, selectedKidId }: { kids: Member[]; selectedKidId?: string }) {
  const { school, paint } = useStore();
  const { grades, reportCards, addGrade, removeGrade, upsertReportCard, removeReportCard } = useSchoolExtras();
  const today = useToday();
  const todayStr = dayKey(today);
  const subjects = subjectMap(school, paint);

  const [localKidId, setLocalKidId] = useState(selectedKidId ?? kids[0]?.id ?? '');
  const activeKid = kids.find((k) => k.id === (selectedKidId ?? localKidId)) ?? kids[0];

  // Add grade modal
  const [gradeModal, setGradeModal] = useState(false);
  const [gSubject, setGSubject] = useState('');
  const [gValue, setGValue] = useState(2.0);
  const [gKind, setGKind] = useState<SchoolGradeKind>('written');
  const [gTitle, setGTitle] = useState('');
  const [gDate, setGDate] = useState(todayStr);

  // Report card editor modal
  const [rcModal, setRcModal] = useState<{ editing?: SchoolReportCard } | null>(null);
  const [rcTitle, setRcTitle] = useState('');
  const [rcDate, setRcDate] = useState(todayStr);
  const [rcGrades, setRcGrades] = useState<Record<string, number>>({});

  const kidSubjects = useMemo(() => {
    if (!activeKid?.timetable) return [...subjects.values()];
    const used = new Set<string>();
    for (const row of activeKid.timetable.cells) {
      for (const id of row) if (id) used.add(id);
    }
    const catalog = subjectsFor(activeKid.timetable.schoolType, school, paint);
    return catalog.sort((a, b) => Number(used.has(b.id)) - Number(used.has(a.id)));
  }, [activeKid, school, paint, subjects]);

  const overview = useMemo(
    () => (activeKid ? computeMemberGrades(activeKid.id, grades, reportCards) : null),
    [activeKid, grades, reportCards],
  );

  const kidReports = useMemo(
    () => (activeKid ? reportCards.filter((r) => r.memberId === activeKid.id).sort((a, b) => b.date.localeCompare(a.date)) : []),
    [activeKid, reportCards],
  );

  if (!activeKid || !overview) return null;

  const openGradeModal = (prefillSubjectId?: string) => {
    setGSubject(prefillSubjectId || kidSubjects[0]?.id || '');
    setGValue(2.0);
    setGKind('written');
    setGTitle('');
    setGDate(todayStr);
    setGradeModal(true);
  };

  const openReportCardModal = (existing?: SchoolReportCard) => {
    if (existing) {
      setRcTitle(existing.title);
      setRcDate(existing.date);
      setRcGrades({ ...existing.grades });
      setRcModal({ editing: existing });
    } else {
      const y = today.getFullYear();
      const term =
        today.getMonth() < 6
          ? `${y - 1}/${String(y).slice(2)} ${t('schoolExtras.halfYear')}`
          : `${y}/${String(y + 1).slice(2)} ${t('schoolExtras.endYear')}`;
      setRcTitle(term);
      setRcDate(todayStr);
      setRcGrades({});
      setRcModal({});
    }
  };

  const saveGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gSubject) return;
    addGrade({
      memberId: activeKid.id,
      subjectId: gSubject,
      value: gValue,
      kind: gKind,
      title: gTitle.trim() || t(`schoolExtras.gradeKind.${gKind}`),
      date: gDate || todayStr,
    });
    playSound(gValue <= 2.3 ? 'gameWin' : 'eventSaved');
    haptic('match');
    setGradeModal(false);
  };

  const saveReportCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rcTitle.trim() || Object.keys(rcGrades).length === 0) return;
    upsertReportCard({
      id: rcModal?.editing?.id,
      memberId: activeKid.id,
      title: rcTitle.trim(),
      date: rcDate || todayStr,
      grades: rcGrades,
    });
    playSound('eventSaved');
    haptic('tap');
    setRcModal(null);
  };

  const headlineAvg = overview.currentOverall ?? overview.lastReportOverall;
  const delta = overview.overallDelta;
  const moodBanner =
    delta != null && delta >= 0.15
      ? { tone: 'up', icon: '🚀', text: t('schoolExtras.moodImproved', { delta: formatAverage(delta) }) }
      : delta != null && delta <= -0.15
        ? { tone: 'encourage', icon: '💪', text: t('schoolExtras.moodEncourage', { delta: formatAverage(Math.abs(delta)) }) }
        : headlineAvg != null && headlineAvg <= 2.2
          ? { tone: 'star', icon: '⭐', text: t('schoolExtras.moodTop') }
          : headlineAvg != null
            ? { tone: 'steady', icon: '✨', text: t('schoolExtras.moodSteady') }
            : null;

  // Star progress bar (1.0 = 100%, 6.0 = 10%)
  const barPct = headlineAvg != null ? Math.max(10, Math.min(100, Math.round(((6 - headlineAvg) / 5) * 100))) : 0;

  return (
    <div className="sx-wrap">
      {!selectedKidId && kids.length > 1 && (
        <div className="sx-kid-pills">
          {kids.map((k) => {
            const on = k.id === activeKid.id;
            return (
              <button
                key={k.id}
                type="button"
                className={`chip ${on ? 'on' : 'off'}`}
                style={on ? { borderColor: k.color, background: `color-mix(in srgb, ${k.color} 22%, var(--surface))` } : undefined}
                onClick={() => setLocalKidId(k.id)}
              >
                <Avatar member={k} size={22} ring={false} />
                {k.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Motivating Cockpit */}
      <section className="sx-card sx-grade-hero">
        <div className="sx-grade-hero-left">
          <div className="sx-grade-hero-head">
            <Avatar member={activeKid} size={34} ring={false} />
            <div>
              <h3>{t('schoolExtras.gradesOverviewTitle', { name: activeKid.name })}</h3>
              {moodBanner && (
                <span className={`sx-mood-pill ${moodBanner.tone}`}>
                  {moodBanner.icon} {moodBanner.text}
                </span>
              )}
            </div>
          </div>

          <div className="sx-grade-kpis">
            <div className="sx-grade-kpi">
              <span className="muted small">{t('schoolExtras.currentAvgLabel')}</span>
              <strong
                className="sx-grade-big"
                style={{ color: overview.currentOverall != null ? gradeColor(overview.currentOverall) : 'var(--muted)' }}
              >
                {overview.currentOverall != null ? formatAverage(overview.currentOverall) : '—'}
              </strong>
            </div>
            <div className="sx-grade-kpi">
              <span className="muted small">{overview.lastReportTitle || t('schoolExtras.lastReportLabel')}</span>
              <strong className="sx-grade-big muted-val">
                {overview.lastReportOverall != null ? formatAverage(overview.lastReportOverall) : '—'}
              </strong>
            </div>
          </div>

          {headlineAvg != null && (
            <div className="sx-grade-bar" aria-hidden>
              <i style={{ width: `${barPct}%`, background: gradeColor(headlineAvg) }} />
            </div>
          )}

          <div className="sx-task-actions">
            <button type="button" className="btn primary" onClick={() => openGradeModal()}>
              + ★ {t('schoolExtras.addGradeBtn')}
            </button>
            <button type="button" className="btn" onClick={() => openReportCardModal()}>
              + 📜 {t('schoolExtras.addReportCardBtn')}
            </button>
          </div>
        </div>

        <GradeTrendChart points={overview.timeline} />
      </section>

      {/* Per-subject grade cards */}
      <section className="sx-card">
        <div className="sx-sec-bar">
          <h3 className="sx-sec-head">
            <span className="sx-sec-orb" aria-hidden>
              📊
            </span>
            {t('schoolExtras.subjectsGradesTitle')}
          </h3>
          <span className="muted small">{t('schoolExtras.weightingHint')}</span>
        </div>

        {overview.bySubject.length === 0 ? (
          <div className="sx-empty-center">
            <span className="sx-empty-big" aria-hidden>
              🌟
            </span>
            <strong>{t('schoolExtras.noGradesYet')}</strong>
            <p className="muted small">{t('schoolExtras.noGradesHint')}</p>
            <div className="sx-task-actions" style={{ marginTop: 8 }}>
              <button type="button" className="btn primary" onClick={() => openGradeModal()}>
                + ★ {t('schoolExtras.addGradeBtn')}
              </button>
              <button type="button" className="btn" onClick={() => openReportCardModal()}>
                + 📜 {t('schoolExtras.addReportCardBtn')}
              </button>
            </div>
          </div>
        ) : (
          <div className="sx-subject-grade-grid">
            {overview.bySubject.map((item) => {
              const sub = subjects.get(item.subjectId);
              const color = sub?.color ?? 'var(--accent)';
              const shownAvg = item.currentAvg ?? item.lastReportGrade;
              return (
                <article key={item.subjectId} className="sx-sub-grade-card" style={{ '--sub-c': color } as CSSProperties}>
                  <div className="sx-sub-grade-head">
                    <span className="sx-pack-badge">{sub?.short ?? item.subjectId.slice(0, 2).toUpperCase()}</span>
                    <div className="sx-sub-grade-title">
                      <strong>{sub?.name ?? item.subjectId}</strong>
                      <div className="sx-sub-grade-meta">
                        {item.writtenAvg != null && <span>📝 {formatAverage(item.writtenAvg)}</span>}
                        {item.oralAvg != null && <span>💬 {formatAverage(item.oralAvg)}</span>}
                        {item.lastReportGrade != null && <span>📜 {formatGrade(item.lastReportGrade)}</span>}
                      </div>
                    </div>
                    <div className="sx-sub-grade-right">
                      {shownAvg != null && (
                        <strong className="sx-sub-avg" style={{ color: gradeColor(shownAvg) }}>
                          {formatAverage(shownAvg)}
                        </strong>
                      )}
                      {item.delta != null && Math.abs(item.delta) >= 0.05 && (
                        <span className={`sx-delta-pill ${item.delta > 0 ? 'up' : 'down'}`}>
                          {item.delta > 0 ? `↗ +${formatAverage(item.delta)}` : `↘ −${formatAverage(Math.abs(item.delta))}`}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="sx-grade-chips">
                    {item.entries.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        className="sx-grade-entry-chip"
                        style={{ '--g-c': gradeColor(g.value) } as CSSProperties}
                        title={`${g.title} (${g.date}) — ${t('schoolExtras.tapToDelete')}`}
                        onClick={() => {
                          if (confirm(t('schoolExtras.confirmDeleteGrade', { title: g.title, grade: formatGrade(g.value) }))) {
                            removeGrade(g.id);
                          }
                        }}
                      >
                        <span>{g.kind === 'oral' ? '💬' : g.kind === 'presentation' ? '🎤' : '📝'}</span>
                        <strong>{formatGrade(g.value)}</strong>
                        <small>{g.title}</small>
                      </button>
                    ))}
                    <button
                      type="button"
                      className="sx-grade-add-mini"
                      aria-label={t('schoolExtras.addGradeBtn')}
                      onClick={() => openGradeModal(item.subjectId)}
                    >
                      +
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Report Cards History */}
      <section className="sx-card">
        <div className="sx-sec-bar">
          <h3 className="sx-sec-head">
            <span className="sx-sec-orb" aria-hidden>
              📜
            </span>
            {t('schoolExtras.reportCardsTitle')}
          </h3>
          <button type="button" className="btn small" onClick={() => openReportCardModal()}>
            + {t('schoolExtras.addReportCardBtn')}
          </button>
        </div>

        {kidReports.length === 0 ? (
          <div className="sx-empty-inline">
            <span aria-hidden>📜</span>
            <span>{t('schoolExtras.noReportCards')}</span>
          </div>
        ) : (
          <div className="sx-rc-list">
            {kidReports.map((rc) => {
              const rcAvg = reportCardAverage(rc);
              return (
                <article key={rc.id} className="sx-rc-card">
                  <div className="sx-rc-head">
                    <div>
                      <strong>{rc.title}</strong>
                      <span className="muted small"> · {rc.date}</span>
                    </div>
                    <div className="sx-rc-right">
                      {rcAvg != null && (
                        <span className="sx-rc-avg" style={{ color: gradeColor(rcAvg) }}>
                          Ø {formatAverage(rcAvg)}
                        </span>
                      )}
                      <button type="button" className="btn small ghost" onClick={() => openReportCardModal(rc)}>
                        {t('common.edit')}
                      </button>
                      <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeReportCard(rc.id)}>
                        ✕
                      </button>
                    </div>
                  </div>
                  <div className="sx-rc-pills">
                    {Object.entries(rc.grades).map(([subId, val]) => {
                      const sub = subjects.get(subId);
                      return (
                        <span
                          key={subId}
                          className="sx-rc-grade-pill"
                          style={{ '--sub-c': sub?.color ?? 'var(--accent)' } as CSSProperties}
                        >
                          <span className="sx-dot" style={{ background: sub?.color ?? 'var(--accent)' }} />
                          <span>{sub?.short ?? subId}</span>
                          <strong style={{ color: gradeColor(val) }}>{formatGrade(val)}</strong>
                        </span>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Individual Grade Modal */}
      {gradeModal && (
        <Modal onClose={() => setGradeModal(false)} label={t('schoolExtras.addGradeBtn')}>
          <form className="modal event-editor" onSubmit={saveGrade}>
            <div className="event-editor-head">
              <h2>★ {t('schoolExtras.addGradeBtn')}</h2>
              <button type="button" className="icon-btn" onClick={() => setGradeModal(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <div className="segmented small" role="tablist">
                {(['written', 'oral', 'presentation'] as SchoolGradeKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={gKind === k}
                    className={gKind === k ? 'active' : ''}
                    onClick={() => setGKind(k)}
                  >
                    {k === 'written' ? '📝 ' : k === 'oral' ? '💬 ' : '🎤 '}
                    {t(`schoolExtras.gradeKind.${k}`)}
                  </button>
                ))}
              </div>
              <div className="field">
                <span>{t('schoolExtras.subjectLabel')}</span>
                <div className="sx-sub-pills">
                  {kidSubjects.map((sub) => {
                    const on = gSubject === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        className={`chip ${on ? 'on' : 'off'}`}
                        style={{
                          borderColor: on ? sub.color : undefined,
                          background: on ? `color-mix(in srgb, ${sub.color} 22%, var(--surface))` : undefined,
                        }}
                        onClick={() => setGSubject(sub.id)}
                      >
                        <span className="sx-dot" style={{ background: sub.color }} />
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="field">
                <span>{t('schoolExtras.gradeValueLabel')}</span>
                <div className="sx-grade-picker-grid">
                  {GRADE_PILLS.map((g) => {
                    const on = Math.abs(gValue - g.value) < 0.04;
                    return (
                      <button
                        key={g.label}
                        type="button"
                        className={`sx-grade-pick ${on ? 'on' : ''}`}
                        style={{ '--g-c': gradeColor(g.value) } as CSSProperties}
                        onClick={() => setGValue(g.value)}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="field-row">
                <label className="field" style={{ flex: 2 }}>
                  <span>{t('schoolExtras.gradeTitleLabel')}</span>
                  <input
                    type="text"
                    value={gTitle}
                    onChange={(e) => setGTitle(e.target.value)}
                    placeholder={t('schoolExtras.gradeTitlePlaceholder')}
                  />
                </label>
                <label className="field" style={{ flex: 1 }}>
                  <span>{t('schoolExtras.examDateLabel')}</span>
                  <input type="date" value={gDate} onChange={(e) => setGDate(e.target.value)} />
                </label>
              </div>
            </div>
            <div className="event-editor-foot">
              <button type="button" className="btn" onClick={() => setGradeModal(false)}>
                {t('common.cancel')}
              </button>
              <div style={{ flex: 1 }} />
              <button type="submit" className="btn primary" disabled={!gSubject}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Report Card Editor Modal */}
      {rcModal && (
        <Modal onClose={() => setRcModal(null)} label={t('schoolExtras.reportCardModalTitle')}>
          <form className="modal event-editor" onSubmit={saveReportCard}>
            <div className="event-editor-head">
              <h2>📜 {t('schoolExtras.reportCardModalTitle')}</h2>
              <button type="button" className="icon-btn" onClick={() => setRcModal(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <div className="field-row">
                <label className="field" style={{ flex: 2 }}>
                  <span>{t('schoolExtras.reportCardTitleLabel')}</span>
                  <input
                    type="text"
                    autoFocus
                    value={rcTitle}
                    onChange={(e) => setRcTitle(e.target.value)}
                    placeholder={t('schoolExtras.reportCardTitlePlaceholder')}
                  />
                </label>
                <label className="field" style={{ flex: 1 }}>
                  <span>{t('schoolExtras.examDateLabel')}</span>
                  <input type="date" value={rcDate} onChange={(e) => setRcDate(e.target.value)} />
                </label>
              </div>
              <div className="sx-rc-editor-list">
                {kidSubjects.map((sub) => {
                  const val = rcGrades[sub.id];
                  return (
                    <div key={sub.id} className="sx-rc-editor-row">
                      <span className="sx-rc-editor-sub">
                        <span className="sx-dot" style={{ background: sub.color }} />
                        {sub.name}
                      </span>
                      <div className="sx-rc-num-pills">
                        {REPORT_CARD_GRADES.map((n) => {
                          const on = val === n;
                          return (
                            <button
                              key={n}
                              type="button"
                              className={`sx-rc-num ${on ? 'on' : ''}`}
                              style={{ '--g-c': gradeColor(n) } as CSSProperties}
                              onClick={() =>
                                setRcGrades((cur) => {
                                  const next = { ...cur };
                                  if (next[sub.id] === n) delete next[sub.id];
                                  else next[sub.id] = n;
                                  return next;
                                })
                              }
                            >
                              {n}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="event-editor-foot">
              <button type="button" className="btn" onClick={() => setRcModal(null)}>
                {t('common.cancel')}
              </button>
              <div style={{ flex: 1 }} />
              <button type="submit" className="btn primary" disabled={!rcTitle.trim() || Object.keys(rcGrades).length === 0}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
