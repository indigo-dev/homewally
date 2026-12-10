import { useEffect, useMemo, useState } from 'react';
import { BirthdayEditor } from '../components/BirthdayEditor';
import { Modal } from '../components/Modal';
import { ViewTabs } from '../components/ViewTabs';
import { t } from '../i18n';
import {
  BIRTHDAY_GROUPS,
  newBirthday,
  nextBirthdayInfo,
  sortBirthdaysUpcoming,
  useBirthdaySettings,
  useBirthdays,
  type Birthday,
  type BirthdayGroup,
  type BirthdayView,
  type UpcomingBirthday,
} from '../lib/birthdays';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { playSound } from '../lib/sounds';
import './birthdays.css';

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
  const { settings, update: updateSettings } = useBirthdaySettings();
  const today = useToday();
  const [view, setView] = useState<BirthdayView>(settings.defaultView);
  const [group, setGroup] = useState<GroupFilter>('all');
  const [query, setQuery] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ b: Birthday; isNew: boolean } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(id);
  }, [notice]);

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

  const showSpotlight = view === 'upcoming' && filtered.length > 0;
  const hero = showSpotlight ? filtered[0] : null;
  const restUpcoming = useMemo(() => (hero ? filtered.slice(1) : filtered), [filtered, hero]);

  const upcomingSegments = useMemo(() => {
    const soon: UpcomingBirthday[] = [];
    const quarter: UpcomingBirthday[] = [];
    const later: UpcomingBirthday[] = [];
    for (const item of restUpcoming) {
      if (item.daysUntil <= 30) soon.push(item);
      else if (item.daysUntil <= 90) quarter.push(item);
      else later.push(item);
    }
    return [
      { id: 'soon', title: t('birthdays.segmentSoon'), items: soon },
      { id: 'quarter', title: t('birthdays.segmentQuarter'), items: quarter },
      { id: 'later', title: t('birthdays.segmentLater'), items: later },
    ].filter((seg) => seg.items.length > 0);
  }, [restUpcoming]);

  const stats = useMemo(() => {
    const in30Days = upcomingAll.filter((x) => x.daysUntil <= 30).length;
    const openGifts = birthdays.reduce((sum, b) => sum + (b.gifts?.filter((g) => g.status !== 'wrapped').length ?? 0), 0);
    return { total: birthdays.length, in30Days, openGifts };
  }, [upcomingAll, birthdays]);

  const detailItem = detailId ? (birthdays.find((b) => b.id === detailId) ?? null) : null;

  return (
    <div className="bday-mod">
      <div className="bday-toolbar">
        <ViewTabs<BirthdayView>
          options={[
            { id: 'upcoming', label: t('birthdays.viewUpcoming') },
            { id: 'months', label: t('birthdays.viewMonths') },
          ]}
          value={view}
          defaultValue={settings.defaultView}
          ariaLabel={t('birthdays.defaultViewLabel')}
          onChange={setView}
          onSetDefault={(next, label) => {
            updateSettings({ defaultView: next });
            setNotice(t('common.defaultViewSaved', { view: label }));
          }}
        />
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
        <div className="bday-toolbar-spacer" />
        <button
          type="button"
          className="btn primary bday-add-btn"
          onClick={() => {
            haptic('tap');
            setEditing({ b: newBirthday(today), isNew: true });
          }}
        >
          {t('calendar.birthdays.addBtn')}
        </button>
      </div>

      {notice && (
        <div className="bday-notice" role="status">
          {notice}
        </div>
      )}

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
        ) : filtered.length === 0 ? (
          <p className="muted bday-no-match">{t('birthdays.noMatches')}</p>
        ) : view === 'upcoming' ? (
          <div className="bday-upcoming-wrap">
            {hero && (
              <section className="bday-month-sec">
                <h3 className="bday-month-head">{hero.isToday ? t('birthdays.heroToday') : t('birthdays.heroNext')}</h3>
                <div className="bday-spotlight-row">
                  <button
                    type="button"
                    className={`bday-hero ${hero.isToday ? 'today' : ''}`}
                    onClick={() => setDetailId(hero.birthday.id)}
                  >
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
                      {(hero.birthday.group || (hero.birthday.gifts?.length ?? 0) > 0) && (
                        <div className="bday-card-meta">
                          {hero.birthday.group && <span className="bday-tag">{t(`birthdays.groups.${hero.birthday.group}`)}</span>}
                          {(hero.birthday.gifts?.length ?? 0) > 0 && (
                            <span className="bday-tag">🎁 {t('birthdays.giftCount', { n: hero.birthday.gifts!.length })}</span>
                          )}
                        </div>
                      )}
                    </div>
                    <span className="bday-hero-count">{countdownLabel(hero.daysUntil)}</span>
                  </button>

                  <aside className="bday-overview-card" aria-label={t('birthdays.overviewTitle')}>
                    <div className="bday-stat">
                      <strong>{stats.total}</strong>
                      <span>{t('birthdays.statTotal')}</span>
                    </div>
                    <div className="bday-stat">
                      <strong>{stats.in30Days}</strong>
                      <span>{t('birthdays.statSoon')}</span>
                    </div>
                    <div className="bday-stat">
                      <strong>{stats.openGifts}</strong>
                      <span>{t('birthdays.statGifts')}</span>
                    </div>
                  </aside>
                </div>
              </section>
            )}

            {upcomingSegments.map((seg) => (
              <section key={seg.id} className="bday-month-sec">
                <h3 className="bday-month-head">
                  {seg.title}
                  <span className="bday-month-count">{seg.items.length}</span>
                </h3>
                <div className={`bday-grid ${seg.items.length === 1 ? 'is-single' : ''}`}>
                  {seg.items.map((item) => (
                    <BirthdayCard key={item.birthday.id} item={item} onOpen={() => setDetailId(item.birthday.id)} />
                  ))}
                </div>
              </section>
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
                <div className={`bday-grid ${items.length === 1 ? 'is-single' : ''}`}>
                  {items.map((item) => (
                    <BirthdayCard key={item.birthday.id} item={item} onOpen={() => setDetailId(item.birthday.id)} />
                  ))}
                </div>
              </section>
            ))}
          </div>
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
  const hasMeta = Boolean(birthday.group || isMilestone || giftCount > 0 || birthday.celebration);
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

      {hasMeta && (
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
      )}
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
          <div className="bday-detail-title">
            <h2>🎂 {birthday.name}</h2>
            <p className="bday-detail-sub muted">
              {fmt(info.date, { weekday: 'long', day: 'numeric', month: 'long' })}
              {info.age !== undefined && ` · ${t('birthdays.turnsAge', { age: info.age })}`}
            </p>
            <div className="bday-detail-badges">
              <span className={`bday-pill ${info.isToday ? 'today' : info.daysUntil <= 7 ? 'soon' : ''}`}>
                {countdownLabel(info.daysUntil)}
              </span>
              {birthday.group && <span className="bday-tag">{t(`birthdays.groups.${birthday.group}`)}</span>}
              {info.isMilestone && <span className="bday-tag milestone">✨ {t('birthdays.milestone')}</span>}
            </div>
          </div>
          <button type="button" className="icon-btn bday-detail-close" onClick={onClose} aria-label={t('common.close')}>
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

        <div className="bday-detail-foot">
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
