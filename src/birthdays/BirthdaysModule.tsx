import { useMemo, useState } from 'react';
import { BirthdayEditor } from '../components/BirthdayEditor';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import {
  BIRTHDAY_GROUPS,
  newBirthday,
  nextBirthdayInfo,
  sortBirthdaysUpcoming,
  useBirthdays,
  type Birthday,
  type BirthdayGroup,
  type UpcomingBirthday,
} from '../lib/birthdays';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import './birthdays.css';

type ViewKind = 'upcoming' | 'months';
type GroupFilter = 'all' | BirthdayGroup;

function countdownLabel(daysUntil: number): string {
  if (daysUntil === 0) return t('birthdays.today');
  if (daysUntil === 1) return t('birthdays.tomorrow');
  return t('birthdays.inDays', { n: daysUntil });
}

function formatCelebrationDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return fmt(new Date(y, m - 1, d), { weekday: 'short', day: 'numeric', month: 'short' });
}

export function BirthdaysModule() {
  const { birthdays, upsert, remove, addGift, cycleGift, removeGift, archiveGift } = useBirthdays();
  const today = useToday();
  const [view, setView] = useState<ViewKind>('upcoming');
  const [group, setGroup] = useState<GroupFilter>('all');
  const [query, setQuery] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ b: Birthday; isNew: boolean } | null>(null);

  const upcomingAll = useMemo(() => sortBirthdaysUpcoming(birthdays, today), [birthdays, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return upcomingAll.filter(({ birthday }) => {
      if (group !== 'all' && (birthday.group ?? 'misc') !== group) return false;
      if (!q) return true;
      return birthday.name.toLowerCase().includes(q) || (birthday.notes ?? '').toLowerCase().includes(q);
    });
  }, [upcomingAll, group, query]);

  const byMonth = useMemo(() => {
    const map = new Map<number, UpcomingBirthday[]>();
    for (const item of filtered) {
      const m = item.birthday.month;
      const list = map.get(m);
      if (list) list.push(item);
      else map.set(m, [item]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.birthday.day - b.birthday.day || a.birthday.name.localeCompare(b.birthday.name));
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [filtered]);

  const hero = upcomingAll[0] && upcomingAll[0].daysUntil <= 14 ? upcomingAll[0] : null;
  const detailItem = detailId ? (birthdays.find((b) => b.id === detailId) ?? null) : null;

  return (
    <div className="bday-mod">
      <div className="bday-toolbar">
        <div className="bday-search-wrap">
          <input
            type="search"
            className="bday-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('birthdays.searchPlaceholder')}
            aria-label={t('birthdays.searchPlaceholder')}
          />
        </div>
        <div className="segmented bday-view-switch" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'upcoming'}
            className={view === 'upcoming' ? 'active' : ''}
            onClick={() => setView('upcoming')}
          >
            {t('birthdays.viewUpcoming')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'months'}
            className={view === 'months' ? 'active' : ''}
            onClick={() => setView('months')}
          >
            {t('birthdays.viewMonths')}
          </button>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            haptic('tap');
            setEditing({ b: newBirthday(today), isNew: true });
          }}
        >
          {t('calendar.birthdays.addBtn')}
        </button>
      </div>

      <div className="bday-filters" role="group" aria-label={t('birthdays.groupLabel')}>
        <button
          type="button"
          className={`chip ${group === 'all' ? 'on' : ''}`}
          aria-pressed={group === 'all'}
          onClick={() => setGroup('all')}
        >
          {t('birthdays.groups.all')}
        </button>
        {BIRTHDAY_GROUPS.map((g) => (
          <button
            key={g}
            type="button"
            className={`chip ${group === g ? 'on' : ''}`}
            aria-pressed={group === g}
            onClick={() => setGroup(g)}
          >
            {t(`birthdays.groups.${g}`)}
          </button>
        ))}
      </div>

      <div className="bday-scroll">
        {birthdays.length === 0 ? (
          <div className="bday-empty">
            <span className="bday-empty-icon" aria-hidden>
              🎂
            </span>
            <h3>{t('birthdays.emptyTitle')}</h3>
            <p className="muted">{t('birthdays.emptyHint')}</p>
            <button type="button" className="btn primary" onClick={() => setEditing({ b: newBirthday(today), isNew: true })}>
              {t('calendar.birthdays.addBtn')}
            </button>
          </div>
        ) : (
          <>
            {hero && group === 'all' && !query.trim() && (
              <button type="button" className={`bday-hero ${hero.isToday ? 'today' : ''}`} onClick={() => setDetailId(hero.birthday.id)}>
                <span className="bday-hero-emoji" aria-hidden>
                  {hero.isToday ? '🎉' : '🎂'}
                </span>
                <div className="bday-hero-body">
                  <span className="bday-hero-kicker">{hero.isToday ? t('birthdays.heroToday') : t('birthdays.heroNext')}</span>
                  <strong>
                    {hero.birthday.name}
                    {hero.age !== undefined && ` · ${t('birthdays.turnsAge', { age: hero.age })}`}
                  </strong>
                  <span className="bday-hero-sub">
                    {fmt(hero.date, { weekday: 'long', day: 'numeric', month: 'long' })}
                    {hero.isMilestone && ` · ✨ ${t('birthdays.milestone')}`}
                    {hero.birthday.celebration && ` · 🎉 ${formatCelebrationDate(hero.birthday.celebration.date)}`}
                  </span>
                </div>
                <span className="bday-hero-count">{countdownLabel(hero.daysUntil)}</span>
              </button>
            )}

            {filtered.length === 0 ? (
              <p className="muted bday-no-match">{t('birthdays.noMatches')}</p>
            ) : view === 'upcoming' ? (
              <div className="bday-grid">
                {filtered.map((item) => (
                  <BirthdayCard key={item.birthday.id} item={item} onOpen={() => setDetailId(item.birthday.id)} />
                ))}
              </div>
            ) : (
              <div className="bday-months">
                {byMonth.map(([m, items]) => (
                  <section key={m} className="bday-month-sec">
                    <h3 className="bday-month-head">
                      {fmt(new Date(2026, m - 1, 1), { month: 'long' })}
                      <span className="bday-month-count">{items.length}</span>
                    </h3>
                    <div className="bday-grid">
                      {items.map((item) => (
                        <BirthdayCard key={item.birthday.id} item={item} onOpen={() => setDetailId(item.birthday.id)} />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {detailItem && (
        <BirthdayDetailModal
          birthday={detailItem}
          today={today}
          onClose={() => setDetailId(null)}
          onEdit={() => {
            setEditing({ b: detailItem, isNew: false });
            setDetailId(null);
          }}
          onAddGift={(title, price) => {
            addGift(detailItem.id, title, price);
            playSound('shopPop');
            haptic('tap');
          }}
          onCycleGift={(giftId) => {
            cycleGift(detailItem.id, giftId);
            playSound('todoDone');
            haptic('tap');
          }}
          onRemoveGift={(giftId) => removeGift(detailItem.id, giftId)}
          onArchiveGift={(giftId) => {
            archiveGift(detailItem.id, giftId, today.getFullYear());
            playSound('eventSaved');
          }}
        />
      )}

      {editing && (
        <BirthdayEditor
          initial={editing.b}
          isNew={editing.isNew}
          onSave={(b) => {
            upsert(b);
            playSound('eventSaved');
            setEditing(null);
          }}
          onDelete={
            editing.isNew
              ? undefined
              : () => {
                  remove(editing.b.id);
                  setEditing(null);
                }
          }
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function BirthdayCard({ item, onOpen }: { item: UpcomingBirthday; onOpen: () => void }) {
  const { birthday, date, daysUntil, age, isToday, isMilestone } = item;
  const giftCount = birthday.gifts?.length ?? 0;
  return (
    <button type="button" className={`bday-card ${isToday ? 'today' : ''} ${isMilestone ? 'milestone' : ''}`} onClick={onOpen}>
      <div className="bday-card-top">
        <div className="bday-card-name-wrap">
          <strong className="bday-card-name">{birthday.name}</strong>
          <span className="bday-card-date">
            {fmt(date, { day: 'numeric', month: 'long' })}
            {age !== undefined && ` · ${t('birthdays.turnsAge', { age })}`}
          </span>
        </div>
        <span className={`bday-pill ${isToday ? 'today' : daysUntil <= 7 ? 'soon' : ''}`}>{countdownLabel(daysUntil)}</span>
      </div>

      <div className="bday-card-meta">
        {birthday.group && <span className="bday-tag">{t(`birthdays.groups.${birthday.group}`)}</span>}
        {isMilestone && <span className="bday-tag milestone">✨ {t('birthdays.milestone')}</span>}
        {giftCount > 0 && <span className="bday-tag">🎁 {t('birthdays.giftCount', { n: giftCount })}</span>}
        {birthday.celebration && (
          <span className="bday-tag party">
            🎉 {formatCelebrationDate(birthday.celebration.date)}
            {birthday.celebration.startTime ? ` · ${birthday.celebration.startTime}` : ''}
          </span>
        )}
      </div>
    </button>
  );
}

function BirthdayDetailModal({
  birthday,
  today,
  onClose,
  onEdit,
  onAddGift,
  onCycleGift,
  onRemoveGift,
  onArchiveGift,
}: {
  birthday: Birthday;
  today: Date;
  onClose: () => void;
  onEdit: () => void;
  onAddGift: (title: string, price?: string) => void;
  onCycleGift: (giftId: string) => void;
  onRemoveGift: (giftId: string) => void;
  onArchiveGift: (giftId: string) => void;
}) {
  const info = nextBirthdayInfo(birthday, today);
  // Surprise protection: gift ideas stay hidden until explicitly tapped open
  const [giftsOpen, setGiftsOpen] = useState(false);
  const [giftTitle, setGiftTitle] = useState('');
  const [giftPrice, setGiftPrice] = useState('');

  const gifts = birthday.gifts ?? [];
  const pastGifts = birthday.pastGifts ?? [];
  const cel = birthday.celebration;

  const submitGift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftTitle.trim()) return;
    onAddGift(giftTitle, giftPrice);
    setGiftTitle('');
    setGiftPrice('');
  };

  return (
    <Modal onClose={onClose} label={birthday.name}>
      <div className="modal bday-detail">
        <div className="bday-detail-head">
          <div>
            <h2>🎂 {birthday.name}</h2>
            <p className="muted">
              {fmt(info.date, { weekday: 'long', day: 'numeric', month: 'long' })}
              {info.age !== undefined && ` · ${t('birthdays.turnsAge', { age: info.age })}`}
              {` · ${countdownLabel(info.daysUntil)}`}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="bday-detail-body">
          {birthday.notes && (
            <div className="bday-detail-box">
              <span className="bday-detail-label">{t('calendar.local.notesLabel')}</span>
              <p className="bday-detail-notes">{birthday.notes}</p>
            </div>
          )}

          {cel && (
            <div className="bday-detail-box party">
              <span className="bday-detail-label">🎉 {t('birthdays.celebrationHeading')}</span>
              <p className="bday-detail-party">
                <strong>{formatCelebrationDate(cel.date)}</strong>
                {cel.startTime && ` · ${cel.startTime}${cel.endTime ? ` – ${cel.endTime}` : ''}`}
                {cel.location && ` · 📍 ${cel.location}`}
              </p>
              {cel.note && <p className="muted small">{cel.note}</p>}
            </div>
          )}

          <div className="bday-detail-box">
            <div className="bday-gifts-head">
              <span className="bday-detail-label">🎁 {t('birthdays.giftsHeading')}</span>
              <button type="button" className="btn small" onClick={() => setGiftsOpen((v) => !v)}>
                {giftsOpen
                  ? t('birthdays.hideGifts')
                  : gifts.length > 0
                    ? t('birthdays.revealGiftsCount', { n: gifts.length })
                    : t('birthdays.revealGifts')}
              </button>
            </div>

            {!giftsOpen ? (
              <p className="muted small bday-surprise-hint">{t('birthdays.surpriseHint')}</p>
            ) : (
              <div className="bday-gifts-content">
                {gifts.length === 0 ? (
                  <p className="muted small">{t('birthdays.noGifts')}</p>
                ) : (
                  <ul className="bday-gift-list">
                    {gifts.map((g) => (
                      <li key={g.id} className={`bday-gift-row st-${g.status}`}>
                        <button
                          type="button"
                          className="bday-gift-status"
                          onClick={() => onCycleGift(g.id)}
                          title={t('birthdays.cycleGiftHint')}
                        >
                          {g.status === 'idea' ? '💡' : g.status === 'bought' ? '🛍️' : '🎀'} {t(`birthdays.giftStatus.${g.status}`)}
                        </button>
                        <span className="bday-gift-title">
                          {g.title}
                          {g.price && <small className="muted"> · {g.price}</small>}
                        </span>
                        <button
                          type="button"
                          className="icon-btn bday-gift-act"
                          title={t('birthdays.archiveGift')}
                          aria-label={t('birthdays.archiveGift')}
                          onClick={() => onArchiveGift(g.id)}
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          className="icon-btn bday-gift-act"
                          title={t('common.delete')}
                          aria-label={t('common.delete')}
                          onClick={() => onRemoveGift(g.id)}
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <form className="bday-gift-form" onSubmit={submitGift}>
                  <input
                    type="text"
                    value={giftTitle}
                    onChange={(e) => setGiftTitle(e.target.value)}
                    placeholder={t('birthdays.giftPlaceholder')}
                  />
                  <input
                    type="text"
                    className="bday-gift-price"
                    value={giftPrice}
                    onChange={(e) => setGiftPrice(e.target.value)}
                    placeholder={t('birthdays.giftPricePlaceholder')}
                  />
                  <button type="submit" className="btn primary" disabled={!giftTitle.trim()}>
                    {t('common.add')}
                  </button>
                </form>

                {pastGifts.length > 0 && (
                  <div className="bday-past-gifts">
                    <span className="bday-detail-label">{t('birthdays.pastGiftsHeading')}</span>
                    <div className="bday-past-list">
                      {pastGifts.map((pg, idx) => (
                        <span key={`${pg.year}-${idx}`} className="bday-tag">
                          {pg.year}: {pg.title}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn" onClick={onEdit}>
            {t('common.edit')}
          </button>
          <button type="button" className="btn primary" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
