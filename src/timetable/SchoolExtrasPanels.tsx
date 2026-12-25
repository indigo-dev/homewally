import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Modal } from '../components/Modal';
import { ViewTabs } from '../components/ViewTabs';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmt, startOfDay } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { subjectMap, subjectsFor } from '../lib/school';
import {
  SUPPLY_PRESETS,
  schoolShoppingItemId,
  supplyEmojiFor,
  useSchoolExtras,
  type SchoolSupply,
  type SupplyPresetId,
} from '../lib/schoolExtras';
import { playSound } from '../lib/sounds';
import { useCheckOff } from '../lib/useCheckOff';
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

const supplyIcon = supplyEmojiFor;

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
  const { supplies, syncSuppliesToShopping, addSupply, toggleSupply, removeSupply, clearNeededSupplies } = useSchoolExtras();
  const hasShopping = useHasShoppingSink(true);
  const subjects = subjectMap(school, paint);

  const [pane, setPane] = useState<'list' | 'pantry'>('list');
  const [name, setName] = useState('');
  const [detail, setDetail] = useState('');
  const [query, setQuery] = useState('');
  const [memberId, setMemberId] = useState(selectedKidId ?? kids[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState('');
  const [shopAddedIds, setShopAddedIds] = useState<string[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string }>();
  const { trigger: triggerCheckOff, isCompleting } = useCheckOff();

  const visibleSubjects = useMemo(() => {
    const kid = kids.find((k) => k.id === memberId) ?? kids[0];
    return kid?.timetable ? subjectsFor(kid.timetable.schoolType, school, paint) : [...subjects.values()];
  }, [kids, memberId, school, paint, subjects]);

  const filtered = useMemo(() => supplies.filter((s) => !s.memberId || kids.some((k) => k.id === s.memberId)), [supplies, kids]);
  const needed = filtered.filter((s) => s.status === 'needed');
  const have = filtered.filter((s) => s.status === 'have');

  const neededNames = useMemo(() => new Set(needed.map((s) => s.name.trim().toLowerCase())), [needed]);
  const visiblePresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SUPPLY_PRESETS;
    return SUPPLY_PRESETS.filter((p) => t(`schoolExtras.presets.${p}`).toLowerCase().includes(q));
  }, [query]);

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
    const presetName = t(`schoolExtras.presets.${preset}`);
    // If the exact preset (with same child/subject) is already on the needed list, toggle it off like Shopping; otherwise add it.
    const existing = needed.find(
      (s) =>
        s.name.trim().toLowerCase() === presetName.toLowerCase() && (s.memberId ?? '') === memberId && (s.subjectId ?? '') === subjectId,
    );
    if (existing) {
      toggleSupply(existing.id);
      playSound('todoDone');
      haptic('tap');
      return;
    }
    addSupply({
      name: presetName,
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
    <div className="sx-shop-shell">
      <ViewTabs<'list' | 'pantry'>
        className="vtabs sx-shop-switch"
        ariaLabel={t('schoolExtras.tabSupplies')}
        value={pane}
        onChange={setPane}
        options={[
          { id: 'list', label: `🎒 ${t('schoolExtras.neededTitle')}${needed.length > 0 ? ` · ${needed.length}` : ''}` },
          { id: 'pantry', label: `✏️ ${t('schoolExtras.pantryTitle')}` },
        ]}
      />

      <div className={`sx-shop-split sx-show-${pane}`}>
        {/* Left column: Active selection ("Zu besorgen") – mirrors Shopping List */}
        <section className="view sx-shop-pane sx-shop-list" aria-label={t('schoolExtras.neededTitle')}>
          <div className="sx-pane-head">
            <h2>🎒 {t('schoolExtras.neededTitle')}</h2>
            {needed.length > 0 && <span className="sx-count">{needed.length}</span>}
            {syncSuppliesToShopping && hasShopping && (
              <span className="sx-sync-badge" title={t('settings.school.syncSuppliesHint')}>
                🛒 {t('schoolExtras.syncActiveBadge')}
              </span>
            )}
            {needed.length > 0 && (
              <button type="button" className="btn small sx-clear-btn" onClick={() => setConfirmClear(true)}>
                {t('schoolExtras.clearSuppliesBtn')}
              </button>
            )}
          </div>

          <div className="sx-pane-scroll">
            {needed.length === 0 ? (
              <div className="sx-empty-center">
                <span className="sx-empty-big" aria-hidden>
                  ✨
                </span>
                <strong>{t('schoolExtras.noneNeeded')}</strong>
                <p className="muted small">{t('schoolExtras.noneNeededHint')}</p>
              </div>
            ) : (
              <div className="sx-list-cards">
                {needed.map((s) => {
                  const kid = s.memberId ? memberById.get(s.memberId) : undefined;
                  const sub = s.subjectId ? subjects.get(s.subjectId) : undefined;
                  const onList =
                    Boolean(syncSuppliesToShopping) || shopAddedIds.includes(s.id) || isItemOnShoppingSink(schoolShoppingItemId(s.id));
                  const completing = isCompleting(s.id);
                  return (
                    <div
                      key={s.id}
                      className={`sx-supply-card ${completing ? 'hw-completing' : ''}`}
                      style={{ '--sub-c': sub?.color ?? kid?.color ?? 'var(--accent)' } as CSSProperties}
                    >
                      <span className="sx-supply-bar" aria-hidden />
                      <button
                        type="button"
                        className="sx-supply-orb"
                        disabled={completing}
                        aria-label={t('schoolExtras.markHave')}
                        title={t('schoolExtras.markHave')}
                        onClick={() => triggerCheckOff(s.id, () => toggleSupply(s.id))}
                      >
                        {completing ? '✓' : supplyIcon(s.name)}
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
                        {hasShopping && !syncSuppliesToShopping && (
                          <button type="button" className="btn small" disabled={onList} onClick={() => putOnShopping(s)}>
                            {onList ? '✓ 🛒' : '🛒'}
                          </button>
                        )}
                        <button type="button" className="icon-btn" aria-label={t('common.delete')} onClick={() => setRemoving(s)}>
                          ✕
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {have.length > 0 && (
              <div className="sx-have-block">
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
                        <button type="button" className="sx-have-del" aria-label={t('common.delete')} onClick={() => setRemoving(s)}>
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right column: Pantry catalog ("Vorrat") – mirrors Shopping Pantry */}
        <section className="view sx-shop-pane sx-shop-pantry" aria-label={t('schoolExtras.pantryTitle')}>
          <div className="sx-pane-head">
            <h2>✏️ {t('schoolExtras.pantryTitle')}</h2>
            <span className="muted small">{t('schoolExtras.pantryHint')}</span>
          </div>

          <div className="sx-pantry-controls">
            <input
              type="search"
              className="sx-pantry-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('schoolExtras.searchPresetsPlaceholder')}
            />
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

          <div className="sx-pane-scroll">
            <div className="sx-tile-grid" aria-label={t('schoolExtras.presetsLabel')}>
              {visiblePresets.map((p) => {
                const vis = PRESET_VISUAL[p];
                const label = t(`schoolExtras.presets.${p}`);
                const picked = neededNames.has(label.toLowerCase());
                return (
                  <button
                    key={p}
                    type="button"
                    className={`sx-tile ${picked ? 'picked' : ''}`}
                    style={{ '--tile-c': vis.color } as CSSProperties}
                    onClick={() => quickAddPreset(p)}
                  >
                    <span className="sx-tile-icon" aria-hidden>
                      {vis.icon}
                    </span>
                    <span className="sx-tile-label">{label}</span>
                    {picked && (
                      <span className="sx-tile-check" aria-hidden>
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <form className="sx-form sx-pantry-form" onSubmit={submit}>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('schoolExtras.supplyNamePlaceholder')}
              />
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
          </div>
        </section>
      </div>
      {removing && (
        <ConfirmDialog
          title={t('common.delete')}
          confirmLabel={t('common.delete')}
          onClose={() => setRemoving(undefined)}
          onConfirm={() => {
            removeSupply(removing.id);
            setRemoving(undefined);
          }}
        >
          {t('schoolExtras.removeNamed', { name: removing.name })}
        </ConfirmDialog>
      )}
      {confirmClear && (
        <ConfirmDialog
          title={t('schoolExtras.clearSuppliesTitle')}
          confirmLabel={t('schoolExtras.clearSuppliesBtn')}
          onConfirm={() => {
            clearNeededSupplies(
              selectedKidId,
              needed.map((s) => s.id),
            );
            playSound('shopPop');
            haptic('tap');
            setConfirmClear(false);
          }}
          onClose={() => setConfirmClear(false)}
        >
          <p>{t('schoolExtras.clearSuppliesConfirm', { n: needed.length })}</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export function SchoolExamsPanel({ kids, selectedKidId }: { kids: Member[]; selectedKidId?: string }) {
  const { school, paint, memberById } = useStore();
  const { exams, addExam, removeExam } = useSchoolExtras();
  const today = useToday();
  const todayKey = dayKey(today);
  const subjects = subjectMap(school, paint);

  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayKey);
  const [memberId, setMemberId] = useState(selectedKidId ?? kids[0]?.id ?? '');
  const [subjectId, setSubjectId] = useState('');
  const [notes, setNotes] = useState('');

  const upcomingExams = useMemo(() => {
    return exams
      .filter((e) => e.date >= todayKey && (!selectedKidId || !e.memberId || e.memberId === selectedKidId))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [exams, todayKey, selectedKidId]);

  const openCreator = () => {
    setMemberId(selectedKidId ?? kids[0]?.id ?? '');
    setDate(todayKey);
    setTitle('');
    setSubjectId('');
    setNotes('');
    setCreating(true);
  };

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
    setCreating(false);
  };

  return (
    <div className="sx-wrap">
      <section className="sx-card">
        <div className="sx-sec-bar">
          <div>
            <h3 className="sx-sec-head">
              <span className="sx-sec-orb" aria-hidden>
                📝
              </span>
              {t('schoolExtras.examsTitle')}
            </h3>
            <span className="muted small">{t('schoolExtras.examsCalendarNote')}</span>
          </div>
          <button type="button" className="btn primary" onClick={openCreator}>
            + {t('schoolExtras.addExamBtn')}
          </button>
        </div>

        {upcomingExams.length === 0 ? (
          <div className="sx-empty-center">
            <span className="sx-empty-big" aria-hidden>
              📝
            </span>
            <strong>{t('schoolExtras.noExams')}</strong>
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
      </section>

      {creating && (
        <Modal onClose={() => setCreating(false)} label={t('schoolExtras.newExamTitle')}>
          <form className="modal event-editor" onSubmit={submitExam}>
            <div className="event-editor-head">
              <h2>📝 {t('schoolExtras.newExamTitle')}</h2>
              <button type="button" className="icon-btn" onClick={() => setCreating(false)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              {kids.length > 0 && (
                <div className="field">
                  <span>{t('timetable.kids')}</span>
                  <KidPills kids={kids} value={memberId} onChange={setMemberId} />
                </div>
              )}
              <label className="field">
                <span>{t('schoolExtras.examsTitle')}</span>
                <input
                  type="text"
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('schoolExtras.examTitlePlaceholder')}
                />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>{t('schoolExtras.examDateLabel')}</span>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </label>
                <label className="field">
                  <span>{t('schoolExtras.subjectGeneral')}</span>
                  <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                    <option value="">{t('schoolExtras.subjectGeneral')}</option>
                    {[...subjects.values()].map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                <span>{t('schoolExtras.examNotesLabel')}</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('schoolExtras.examNotesPlaceholder')}
                />
              </label>
            </div>
            <div className="event-editor-foot">
              <button type="button" className="btn" onClick={() => setCreating(false)}>
                {t('common.cancel')}
              </button>
              <div style={{ flex: 1 }} />
              <button type="submit" className="btn primary" disabled={!title.trim()}>
                {t('common.save')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

export function SchoolPackPanel({ kids }: { kids: Member[] }) {
  const { school, paint } = useStore();
  const { packHints, setPackHint } = useSchoolExtras();
  const subjects = subjectMap(school, paint);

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

  return (
    <div className="sx-wrap">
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
