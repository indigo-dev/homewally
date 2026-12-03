import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmt, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { subjectMap, subjectsFor } from '../lib/school';
import { SUPPLY_PRESETS, schoolShoppingItemId, useSchoolExtras, type SchoolSupply, type SupplyPresetId } from '../lib/schoolExtras';
import { playSound } from '../lib/sounds';
import { addToShoppingSink, isItemOnShoppingSink, useHasShoppingSink } from '../modules/shoppingProviders';
import { useStore } from '../store';
import type { Member } from '../types';

const PRESET_VISUAL: Record<SupplyPresetId, { icon: string; color: string }> = {
  gridA4: { icon: '📘', color: '#3b82f6' },
  linedA4: { icon: '📗', color: '#10b981' },
  gridA5: { icon: '📓', color: '#6366f1' },
  linedA5: { icon: '📔', color: '#14b8a6' },
  vocabA5: { icon: '📙', color: '#f59e0b' },
  vocabA4: { icon: '📕', color: '#ef4444' },
  musicBook: { icon: '🎵', color: '#ec4899' },
  drawingPad: { icon: '🎨', color: '#a855f7' },
  folder: { icon: '📂', color: '#0ea5e9' },
  ruler: { icon: '📏', color: '#f97316' },
  setSquare: { icon: '📐', color: '#0284c7' },
  compass: { icon: '🧭', color: '#64748b' },
  pen: { icon: '🖋️', color: '#4f46e5' },
  pencil: { icon: '✏️', color: '#eab308' },
  coloredPencils: { icon: '🖍️', color: '#f43f5e' },
  eraser: { icon: '🧽', color: '#fb7185' },
  sharpener: { icon: '⚙️', color: '#64748b' },
  glue: { icon: '🧴', color: '#22c55e' },
  scissors: { icon: '✂️', color: '#ef4444' },
  gymBag: { icon: '👟', color: '#14b8a6' },
};

function supplyIcon(name: string): string {
  const low = name.toLowerCase();
  if (low.includes('vokabel') || low.includes('vocab')) return '📙';
  if (low.includes('kariert') || low.includes('squared')) return '📘';
  if (low.includes('liniert') || low.includes('lined')) return '📗';
  if (low.includes('noten') || low.includes('music')) return '🎵';
  if (low.includes('zeichen') || low.includes('drawing')) return '🎨';
  if (low.includes('hefter') || low.includes('folder')) return '📂';
  if (low.includes('geodreieck') || low.includes('set square')) return '📐';
  if (low.includes('lineal') || low.includes('ruler')) return '📏';
  if (low.includes('zirkel') || low.includes('compass')) return '🧭';
  if (low.includes('füller') || low.includes('pen')) return '🖋️';
  if (low.includes('buntstift') || low.includes('colour')) return '🖍️';
  if (low.includes('radier') || low.includes('eraser')) return '🧽';
  if (low.includes('klebe') || low.includes('glue')) return '🧴';
  if (low.includes('schere') || low.includes('scissor')) return '✂️';
  if (low.includes('turn') || low.includes('pe ')) return '👟';
  return '✏️';
}

function KidPills({ kids, value, onChange }: { kids: Member[]; value: string; onChange: (id: string) => void }) {
  if (kids.length === 0) return null;
  return (
    <div className="sx-kid-pills" role="group" aria-label={t('timetable.kids')}>
      <button type="button" className={`chip ${value === '' ? 'on' : 'off'}`} aria-pressed={value === ''} onClick={() => onChange('')}>
        {t('schoolExtras.forAllKids')}
      </button>
      {kids.map((k) => {
        const on = value === k.id;
        return (
          <button
            key={k.id}
            type="button"
            className={`chip ${on ? 'on' : 'off'}`}
            style={{
              borderColor: on ? k.color : undefined,
              background: on ? `color-mix(in srgb, ${k.color} 22%, var(--surface))` : undefined,
            }}
            aria-pressed={on}
            onClick={() => onChange(k.id)}
          >
            <Avatar member={k} size={22} ring={false} />
            {k.name}
          </button>
        );
      })}
    </div>
  );
}

export function SchoolSuppliesPanel({ kids, selectedKidId }: { kids: Member[]; selectedKidId?: string }) {
  const { school, paint, memberById } = useStore();
  const { supplies, addSupply, toggleSupply, removeSupply } = useSchoolExtras();
  const hasShopping = useHasShoppingSink();
  const subjects = subjectMap(school, paint);

  const [name, setName] = useState('');
  const [detail, setDetail] = useState('');
  const [memberId, setMemberId] = useState(selectedKidId ?? kids[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState('');
  const [shopAddedIds, setShopAddedIds] = useState<string[]>([]);

  const visibleSubjects = useMemo(() => {
    const kid = kids.find((k) => k.id === memberId) ?? kids[0];
    return kid?.timetable ? subjectsFor(kid.timetable.schoolType, school, paint) : [...subjects.values()];
  }, [kids, memberId, school, paint, subjects]);

  const filtered = useMemo(
    () => (selectedKidId ? supplies.filter((s) => !s.memberId || s.memberId === selectedKidId) : supplies),
    [supplies, selectedKidId],
  );
  const needed = filtered.filter((s) => s.status === 'needed');
  const have = filtered.filter((s) => s.status === 'have');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addSupply({
      name,
      detail,
      memberId: memberId || undefined,
      subjectId: subjectId || undefined,
    });
    playSound('shopPop');
    haptic('tap');
    setName('');
    setDetail('');
  };

  const quickAddPreset = (preset: SupplyPresetId) => {
    addSupply({
      name: t(`schoolExtras.presets.${preset}`),
      memberId: memberId || undefined,
      subjectId: subjectId || undefined,
    });
    playSound('shopPop');
    haptic('tap');
  };

  const putOnShopping = (s: SchoolSupply) => {
    if (!addToShoppingSink(schoolShoppingItemId(s.id), 1)) return;
    playSound('shopPop');
    haptic('tap');
    setShopAddedIds((cur) => (cur.includes(s.id) ? cur : [...cur, s.id]));
  };

  return (
    <div className="sx-wrap">
      {/* Needed supplies first – immediately actionable */}
      <section className="sx-section">
        <div className="sx-sec-bar">
          <h3 className="sx-sec-head">
            <span className="sx-sec-orb" aria-hidden>
              🎒
            </span>
            {t('schoolExtras.neededTitle')}
            <span className="sx-count">{needed.length}</span>
          </h3>
        </div>
        {needed.length === 0 ? (
          <div className="sx-empty-pill">
            <span aria-hidden>✨</span>
            <span>{t('schoolExtras.noneNeeded')}</span>
          </div>
        ) : (
          <div className="sx-supply-grid">
            {needed.map((s) => {
              const kid = s.memberId ? memberById.get(s.memberId) : undefined;
              const sub = s.subjectId ? subjects.get(s.subjectId) : undefined;
              const onList = shopAddedIds.includes(s.id) || isItemOnShoppingSink(schoolShoppingItemId(s.id));
              return (
                <div
                  key={s.id}
                  className="sx-supply-card"
                  style={{ '--sub-c': sub?.color ?? kid?.color ?? 'var(--accent)' } as CSSProperties}
                >
                  <span className="sx-supply-bar" aria-hidden />
                  <button
                    type="button"
                    className="sx-supply-orb"
                    aria-label={t('schoolExtras.markHave')}
                    title={t('schoolExtras.markHave')}
                    onClick={() => {
                      toggleSupply(s.id);
                      playSound('todoDone');
                      haptic('tap');
                    }}
                  >
                    {supplyIcon(s.name)}
                  </button>
                  <div className="sx-row-main">
                    <strong>
                      {s.name}
                      {s.detail && <span className="muted"> · {s.detail}</span>}
                    </strong>
                    <div className="sx-row-tags">
                      {sub && (
                        <span className="sx-tag sub" style={{ '--sub-c': sub.color } as CSSProperties}>
                          {sub.name}
                        </span>
                      )}
                      {kid && (
                        <span className="sx-tag kid">
                          <Avatar member={kid} size={16} ring={false} />
                          {kid.name}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="sx-supply-actions">
                    {hasShopping && (
                      <button type="button" className="btn small" disabled={onList} onClick={() => putOnShopping(s)}>
                        {onList ? '✓ 🛒' : '🛒'}
                      </button>
                    )}
                    <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeSupply(s.id)}>
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Visual pantry-style supply picker */}
      <section className="sx-card">
        <div className="sx-picker-head">
          <h3>✏️ {t('schoolExtras.addSupplyTitle')}</h3>
          <div className="sx-picker-ctx">
            <KidPills kids={kids} value={memberId} onChange={setMemberId} />
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label={t('schoolExtras.subjectGeneral')}>
              <option value="">{t('schoolExtras.subjectGeneral')}</option>
              {visibleSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="sx-tile-grid" aria-label={t('schoolExtras.presetsLabel')}>
          {SUPPLY_PRESETS.map((p) => {
            const vis = PRESET_VISUAL[p];
            return (
              <button
                key={p}
                type="button"
                className="sx-tile"
                style={{ '--tile-c': vis.color } as CSSProperties}
                onClick={() => quickAddPreset(p)}
              >
                <span className="sx-tile-icon" aria-hidden>
                  {vis.icon}
                </span>
                <span className="sx-tile-label">{t(`schoolExtras.presets.${p}`)}</span>
              </button>
            );
          })}
        </div>

        <form className="sx-form" onSubmit={submit}>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('schoolExtras.supplyNamePlaceholder')} />
          <input
            type="text"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder={t('schoolExtras.supplyDetailPlaceholder')}
          />
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            {t('common.add')}
          </button>
        </form>
      </section>

      {have.length > 0 && (
        <section className="sx-section">
          <h3 className="sx-sec-head">
            <span className="sx-sec-orb ok" aria-hidden>
              ✓
            </span>
            {t('schoolExtras.haveTitle')}
            <span className="sx-count">{have.length}</span>
          </h3>
          <div className="sx-have-chips">
            {have.map((s) => {
              const kid = s.memberId ? memberById.get(s.memberId) : undefined;
              return (
                <div key={s.id} className="sx-have-pill">
                  <button
                    type="button"
                    className="sx-have-btn"
                    aria-label={t('schoolExtras.markNeeded')}
                    onClick={() => {
                      toggleSupply(s.id);
                      playSound('shopPop');
                    }}
                  >
                    <span>{supplyIcon(s.name)}</span>
                    {kid && <Avatar member={kid} size={16} ring={false} />}
                    <span>{s.name}</span>
                  </button>
                  <button type="button" className="sx-have-del" aria-label={t('common.delete')} onClick={() => removeSupply(s.id)}>
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export function SchoolExamsAndPackPanel({ kids, selectedKidId }: { kids: Member[]; selectedKidId?: string }) {
  const { school, paint, memberById } = useStore();
  const { exams, packHints, addExam, removeExam, setPackHint } = useSchoolExtras();
  const today = useToday();
  const todayKey = dayKey(today);
  const subjects = subjectMap(school, paint);

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayKey);
  const [memberId, setMemberId] = useState(selectedKidId ?? kids[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState('');
  const [notes, setNotes] = useState('');

  const usedSubjectIds = useMemo(() => {
    const ids = new Set<string>();
    for (const k of kids) {
      if (!k.timetable) continue;
      for (const row of k.timetable.cells) {
        for (const id of row) if (id) ids.add(id);
      }
    }
    return [...ids];
  }, [kids]);

  const upcomingExams = useMemo(() => {
    return exams
      .filter((e) => e.date >= todayKey && (!selectedKidId || !e.memberId || e.memberId === selectedKidId))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [exams, todayKey, selectedKidId]);

  const submitExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    const sub = subjectId ? subjects.get(subjectId) : undefined;
    const fullTitle = sub && !title.toLowerCase().includes(sub.name.toLowerCase()) ? `${sub.name}: ${title.trim()}` : title.trim();
    addExam({
      title: fullTitle,
      date,
      memberId: memberId || undefined,
      subjectId: subjectId || undefined,
      notes: notes.trim() || undefined,
    });
    playSound('eventSaved');
    haptic('tap');
    setTitle('');
    setNotes('');
  };

  return (
    <div className="sx-wrap">
      <section className="sx-card">
        <div className="sx-sec-bar">
          <h3 className="sx-sec-head">
            <span className="sx-sec-orb" aria-hidden>
              📝
            </span>
            {t('schoolExtras.examsTitle')}
          </h3>
          <span className="muted small">{t('schoolExtras.examsCalendarNote')}</span>
        </div>

        {upcomingExams.length === 0 ? (
          <div className="sx-empty-pill">
            <span aria-hidden>📅</span>
            <span>{t('schoolExtras.noExams')}</span>
          </div>
        ) : (
          <div className="sx-exam-grid">
            {upcomingExams.map((ex) => {
              const [y, m, d] = ex.date.split('-').map(Number);
              const exDate = new Date(y, m - 1, d);
              const days = Math.round((startOfDay(exDate).getTime() - startOfDay(today).getTime()) / 86_400_000);
              const kid = ex.memberId ? memberById.get(ex.memberId) : undefined;
              const sub = ex.subjectId ? subjects.get(ex.subjectId) : undefined;
              return (
                <article
                  key={ex.id}
                  className={`sx-exam-card ${days <= 3 ? 'soon' : ''}`}
                  style={{ '--sub-c': sub?.color ?? kid?.color ?? 'var(--accent)' } as CSSProperties}
                >
                  <div className="sx-cal-leaf" aria-hidden>
                    <span className="sx-cal-month">{fmt(exDate, { month: 'short' })}</span>
                    <strong className="sx-cal-day">{d}</strong>
                  </div>
                  <div className="sx-row-main">
                    <strong>{ex.title}</strong>
                    {ex.notes && <span className="muted small">{ex.notes}</span>}
                    <div className="sx-row-tags">
                      <span className={`sx-tag ${days <= 3 ? 'soon' : 'accent'}`}>
                        {days === 0 ? t('common.today') : days === 1 ? t('common.tomorrow') : t('dashboard.inDays', { n: days })}
                      </span>
                      {kid && (
                        <span className="sx-tag kid">
                          <Avatar member={kid} size={16} ring={false} />
                          {kid.name}
                        </span>
                      )}
                    </div>
                  </div>
                  <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeExam(ex.id)}>
                    ✕
                  </button>
                </article>
              );
            })}
          </div>
        )}

        <form className="sx-form sx-exam-form" onSubmit={submitExam}>
          <KidPills kids={kids} value={memberId} onChange={setMemberId} />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('schoolExtras.examTitlePlaceholder')}
          />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">{t('schoolExtras.subjectGeneral')}</option>
            {[...subjects.values()].map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('schoolExtras.examNotesPlaceholder')}
          />
          <button type="submit" className="btn primary" disabled={!title.trim()}>
            {t('common.add')}
          </button>
        </form>
      </section>

      <section className="sx-card">
        <div className="sx-sec-bar">
          <h3 className="sx-sec-head">
            <span className="sx-sec-orb" aria-hidden>
              🎒
            </span>
            {t('schoolExtras.packHintsTitle')}
          </h3>
          <span className="muted small">{t('schoolExtras.packHintsNote')}</span>
        </div>
        {usedSubjectIds.length === 0 ? (
          <p className="muted small">{t('schoolExtras.packHintsEmpty')}</p>
        ) : (
          <div className="sx-pack-grid">
            {usedSubjectIds.map((id) => {
              const sub = subjects.get(id);
              if (!sub) return null;
              return (
                <label key={id} className="sx-pack-card" style={{ '--sub-c': sub.color } as CSSProperties}>
                  <div className="sx-pack-head">
                    <span className="sx-pack-badge">{sub.short}</span>
                    <span className="sx-pack-sub">{sub.name}</span>
                  </div>
                  <input
                    type="text"
                    value={packHints[id] ?? ''}
                    onChange={(e) => setPackHint(id, e.target.value)}
                    placeholder={t('schoolExtras.packHintPlaceholder')}
                  />
                </label>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
