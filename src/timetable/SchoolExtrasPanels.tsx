import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ViewTabs } from '../components/ViewTabs';
import { t } from '../i18n';
import { useToday } from '../lib/clock';
import { dayKey, fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { subjectMap, subjectsFor, timetableCellsForDate } from '../lib/school';
import {
  SUPPLY_PRESETS,
  packCheckKey,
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
import type { Member, Subject } from '../types';

const PRESET_ICON: Record<SupplyPresetId, string> = {
  gridA4: '📘',
  linedA4: '📗',
  gridA5: '📓',
  linedA5: '📔',
  vocabA5: '📙',
  vocabA4: '📕',
  musicBook: '🎵',
  drawingPad: '🎨',
  folder: '📂',
  ruler: '📏',
  setSquare: '📐',
  compass: '🧭',
  pen: '🖋️',
  pencil: '✏️',
  coloredPencils: '🖍️',
  eraser: '🧽',
  sharpener: '⚙️',
  glue: '🧴',
  scissors: '✂️',
  gymBag: '👟',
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
          { id: 'list', label: `${t('schoolExtras.neededTitle')}${needed.length > 0 ? ` · ${needed.length}` : ''}` },
          { id: 'pantry', label: t('schoolExtras.pantryTitle') },
        ]}
      />

      <div className={`sx-shop-split sx-show-${pane}`}>
        {/* Left column: Active selection ("Zu besorgen") – mirrors Shopping List */}
        <section className="view sx-shop-pane sx-shop-list" aria-label={t('schoolExtras.neededTitle')}>
          <div className="sx-pane-head">
            <h2>{t('schoolExtras.neededTitle')}</h2>
            {needed.length > 0 && <span className="sx-count">{needed.length}</span>}
            {syncSuppliesToShopping && hasShopping && (
              <span className="sx-sync-badge" title={t('settings.school.syncSuppliesHint')}>
                {t('schoolExtras.syncActiveBadge')}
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
            <h2>{t('schoolExtras.pantryTitle')}</h2>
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
                const label = t(`schoolExtras.presets.${p}`);
                const picked = neededNames.has(label.toLowerCase());
                return (
                  <button key={p} type="button" className={`sx-tile ${picked ? 'picked' : ''}`} onClick={() => quickAddPreset(p)}>
                    <span className="sx-tile-icon" aria-hidden>
                      {PRESET_ICON[p]}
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

/** Hint editor for when the subject tab is switched off; otherwise hints are edited with the subject itself. */
export function PackHintField({ value, onChange, autoFocus }: { value: string; onChange: (hint: string) => void; autoFocus?: boolean }) {
  return (
    <label className="field">
      <span>{t('schoolExtras.packHintLabel')}</span>
      <input
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('schoolExtras.packHintPlaceholder')}
      />
      <small className="muted">{t('schoolExtras.packHintsNote')}</small>
    </label>
  );
}

/** Checklist for the next school day. Hints belong to the subject and are maintained there. */
export function SchoolPackCard({ kids, dateFor }: { kids: Member[]; dateFor: (kid: Member) => Date | undefined }) {
  const { school, paint } = useStore();
  const { packHints, packChecked = {}, dayOverrides = [], togglePackChecked } = useSchoolExtras();
  const { trigger, isCompleting } = useCheckOff();
  const subjects = subjectMap(school, paint);
  const today = useToday();

  return (
    <section className="sx-card">
      <h3 className="sx-sec-head">{t('schoolExtras.packTitle')}</h3>
      {kids.map((kid) => {
        if (!kid.timetable) return null;
        const date = dateFor(kid);
        const ymd = date ? dayKey(date) : '';
        const ov = dayOverrides.find((o) => o.memberId === kid.id && o.date === ymd);
        const row = date ? (timetableCellsForDate(kid.timetable, date)[date.getDay() - 1] ?? []) : [];
        const ids = new Set(row.filter((id, idx): id is string => Boolean(id) && !ov?.cancelledPeriods?.includes(idx)));
        const items = [...ids].flatMap((id) => subjects.get(id) ?? []);
        const checked = new Set(packChecked[packCheckKey(kid.id, ymd)]);
        const renderItem = (sub: Subject) => {
          const key = `${kid.id}|${ymd}|${sub.id}`;
          const completing = isCompleting(key);
          const done = checked.has(sub.id) || completing;
          const commit = () => togglePackChecked(kid.id, ymd, sub.id, today);
          return (
            <button
              key={sub.id}
              type="button"
              className={`sx-pack-check ${done ? 'is-done' : ''} ${completing ? 'hw-completing' : ''}`}
              aria-pressed={done}
              disabled={completing}
              onClick={() => {
                if (!done) {
                  trigger(key, commit);
                  return;
                }
                commit();
                playSound('shopPop');
                haptic('tap');
              }}
            >
              <span className="sx-pack-check-box" aria-hidden>
                {done ? '✓' : ''}
              </span>
              <span className="sx-pack-check-text">
                <strong>{sub.name}</strong>
                {packHints[sub.id] && <span>{packHints[sub.id]}</span>}
              </span>
            </button>
          );
        };
        return (
          <div key={kid.id} className="sx-pack-kid">
            <header className="sx-pack-head">
              <Avatar member={kid} size={28} ring={false} />
              <div>
                <strong>{kid.name}</strong>
                <span className="muted small">
                  {date ? fmt(date, { weekday: 'long', day: 'numeric', month: 'short' }) : t('schoolExtras.packNoDay')}
                </span>
              </div>
              {items.length > 0 && (
                <span className="sx-count">
                  {items.filter((s) => checked.has(s.id)).length}/{items.length}
                </span>
              )}
            </header>
            {ov?.note && <p className="muted small">{ov.note}</p>}
            {items.some((s) => packHints[s.id]) && (
              <div className="sx-pack-hints">{items.filter((s) => packHints[s.id]).map(renderItem)}</div>
            )}
            {items.some((s) => !packHints[s.id]) && (
              <div className="sx-pack-plain">{items.filter((s) => !packHints[s.id]).map(renderItem)}</div>
            )}
          </div>
        );
      })}
    </section>
  );
}
