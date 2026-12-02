import { useMemo, useState } from 'react';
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

  const pickPreset = (preset: SupplyPresetId) => {
    setName(t(`schoolExtras.presets.${preset}`));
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
      <section className="sx-card">
        <h3>✏️ {t('schoolExtras.addSupplyTitle')}</h3>
        <div className="sx-presets" aria-label={t('schoolExtras.presetsLabel')}>
          {SUPPLY_PRESETS.map((p) => (
            <button key={p} type="button" className="chip" onClick={() => pickPreset(p)}>
              {t(`schoolExtras.presets.${p}`)}
            </button>
          ))}
        </div>

        <form className="sx-form" onSubmit={submit}>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('schoolExtras.supplyNamePlaceholder')} />
          <input
            type="text"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder={t('schoolExtras.supplyDetailPlaceholder')}
          />
          {kids.length > 0 && (
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">{t('schoolExtras.forAllKids')}</option>
              {kids.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          )}
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            <option value="">{t('schoolExtras.subjectGeneral')}</option>
            {visibleSubjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            {t('common.add')}
          </button>
        </form>
      </section>

      <section className="sx-section">
        <h3 className="sx-sec-head">
          {t('schoolExtras.neededTitle')} <span className="sx-count">{needed.length}</span>
        </h3>
        {needed.length === 0 ? (
          <p className="muted small">{t('schoolExtras.noneNeeded')}</p>
        ) : (
          <div className="sx-list">
            {needed.map((s) => {
              const kid = s.memberId ? memberById.get(s.memberId) : undefined;
              const sub = s.subjectId ? subjects.get(s.subjectId) : undefined;
              const onList = shopAddedIds.includes(s.id) || isItemOnShoppingSink(schoolShoppingItemId(s.id));
              return (
                <div key={s.id} className="sx-row">
                  <button
                    type="button"
                    className="sx-check"
                    aria-label={t('schoolExtras.markHave')}
                    onClick={() => {
                      toggleSupply(s.id);
                      playSound('todoDone');
                      haptic('tap');
                    }}
                  />
                  <div className="sx-row-main">
                    <strong>
                      {s.name}
                      {s.detail && <span className="muted"> · {s.detail}</span>}
                    </strong>
                    <div className="sx-row-tags">
                      {sub && <span className="sx-tag">{sub.name}</span>}
                      {kid && (
                        <span className="sx-tag kid">
                          <Avatar member={kid} size={16} ring={false} />
                          {kid.name}
                        </span>
                      )}
                    </div>
                  </div>
                  {hasShopping && (
                    <button type="button" className="btn small" disabled={onList} onClick={() => putOnShopping(s)}>
                      {onList ? `✓ 🛒` : `🛒 ${t('schoolExtras.toShopping')}`}
                    </button>
                  )}
                  <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeSupply(s.id)}>
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {have.length > 0 && (
        <section className="sx-section">
          <h3 className="sx-sec-head">
            {t('schoolExtras.haveTitle')} <span className="sx-count">{have.length}</span>
          </h3>
          <div className="sx-list">
            {have.map((s) => (
              <div key={s.id} className="sx-row done">
                <button
                  type="button"
                  className="sx-check on"
                  aria-label={t('schoolExtras.markNeeded')}
                  onClick={() => {
                    toggleSupply(s.id);
                    playSound('shopPop');
                  }}
                >
                  ✓
                </button>
                <div className="sx-row-main">
                  <strong>
                    {s.name}
                    {s.detail && <span className="muted"> · {s.detail}</span>}
                  </strong>
                </div>
                <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => removeSupply(s.id)}>
                  ✕
                </button>
              </div>
            ))}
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
        <h3>📝 {t('schoolExtras.examsTitle')}</h3>
        <p className="muted small">{t('schoolExtras.examsCalendarNote')}</p>
        <form className="sx-form" onSubmit={submitExam}>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('schoolExtras.examTitlePlaceholder')}
          />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          {kids.length > 0 && (
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">{t('schoolExtras.forAllKids')}</option>
              {kids.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          )}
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

        {upcomingExams.length === 0 ? (
          <p className="muted small">{t('schoolExtras.noExams')}</p>
        ) : (
          <div className="sx-list">
            {upcomingExams.map((ex) => {
              const [y, m, d] = ex.date.split('-').map(Number);
              const exDate = new Date(y, m - 1, d);
              const days = Math.round((startOfDay(exDate).getTime() - startOfDay(today).getTime()) / 86_400_000);
              const kid = ex.memberId ? memberById.get(ex.memberId) : undefined;
              return (
                <div key={ex.id} className="sx-row">
                  <div className="sx-row-main">
                    <strong>📝 {ex.title}</strong>
                    <div className="sx-row-tags">
                      <span className="sx-tag">{fmt(exDate, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                      <span className="sx-tag accent">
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
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="sx-card">
        <h3>🎒 {t('schoolExtras.packHintsTitle')}</h3>
        <p className="muted small">{t('schoolExtras.packHintsNote')}</p>
        {usedSubjectIds.length === 0 ? (
          <p className="muted small">{t('schoolExtras.packHintsEmpty')}</p>
        ) : (
          <div className="sx-pack-grid">
            {usedSubjectIds.map((id) => {
              const sub = subjects.get(id);
              if (!sub) return null;
              return (
                <label key={id} className="sx-pack-row">
                  <span className="sx-pack-sub">{sub.name}</span>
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
