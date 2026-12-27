import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { BirthdayEditor } from '../components/BirthdayEditor';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import {
  birthdaysInYearByDay,
  changeGiftWithUndo,
  pendingBirthdayRequest,
  clearBirthdayRequest,
  upcomingCelebration,
  defaultBirthdayFeature,
  newBirthday,
  nextBirthdayInfo,
  sortBirthdaysUpcoming,
  useBirthdaySettings,
  useBirthdays,
  visibleBirthdayFeatures,
  type Birthday,
  type BirthdayFeatureId,
  type UpcomingBirthday,
  type YearDayBirthday,
} from '../lib/birthdays';
import { useToday } from '../lib/clock';
import { addDays, fmt, isSameDay, startOfWeek, weekdayNames } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { useSessionScroll, useSessionState, useSessionTab } from '../lib/hooks';
import { uid } from '../lib/id';
import { playSound } from '../lib/sounds';
import { parseVcardBirthdays, planBirthdayImport, type ImportedBirthday } from '../lib/vcard';
import { usePetLookup, type PetLookupEntry } from '../modules/petLookup';
import { readAndroidBirthdayContacts } from '../native/contacts';
import { capabilities } from '../native/platform';
import { useStore } from '../store';
import type { Member } from '../types';
import './birthdays.css';

function countdownLabel(daysUntil: number): string {
  if (daysUntil === 0) return t('birthdays.today');
  if (daysUntil === 1) return t('birthdays.tomorrow');
  return t('birthdays.inDays', { n: daysUntil });
}

function formatCelebrationDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return fmt(new Date(y, m - 1, d), { day: 'numeric', month: 'short', year: 'numeric' });
}

export function BirthdaysModule() {
  useLanguage();
  const { settings: appSettings, memberById, deviceMemberId } = useStore();
  const pets = usePetLookup();
  const petById = useMemo(() => new Map(pets.map((p) => [p.id, p])), [pets]);
  const { birthdays, upsert, remove, addGift, cycleGift } = useBirthdays();
  const { settings } = useBirthdaySettings();
  const today = useToday();
  const visibleFeatures = useMemo(() => visibleBirthdayFeatures(settings), [settings]);
  const [activeView, setView] = useSessionTab<BirthdayFeatureId>('birthdays', defaultBirthdayFeature(settings), visibleFeatures);
  const [query, setQuery] = useSessionState('birthdays:query', '');
  const [calendarYear, setCalendarYear] = useSessionState('birthdays:year', () => today.getFullYear());
  const scrollRef = useSessionScroll<HTMLDivElement>(`birthdays:scroll:${activeView}`);
  const [dayPicker, setDayPicker] = useState<{ date: Date; entries: YearDayBirthday[] } | null>(null);
  const [request] = useState(pendingBirthdayRequest);
  const [detail, setDetail] = useState<{ id: string; year?: number } | null>(() =>
    request && birthdays.some((b) => b.id === request.id) ? request : null,
  );
  const [editing, setEditing] = useState<{ b: Birthday; isNew: boolean } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importCandidates, setImportCandidates] = useState<ImportedBirthday[] | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(() =>
    request && !detail ? { message: t('birthdays.personMissing'), error: true } : null,
  );
  const vcfRef = useRef<HTMLInputElement>(null);

  useEffect(clearBirthdayRequest, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(id);
  }, [toast]);

  const importPlan = useMemo(
    () => (importCandidates ? planBirthdayImport(birthdays, importCandidates) : null),
    [birthdays, importCandidates],
  );

  const onVcfFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const parsed = parseVcardBirthdays(await file.text());
      if (!parsed.length) {
        setImportCandidates(null);
        setImportError(t('birthdays.importEmpty'));
        return;
      }
      setImportCandidates(parsed);
    } catch {
      setImportError(t('birthdays.importError'));
    }
  };

  const loadAndroidContacts = async () => {
    if (importBusy) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const res = await readAndroidBirthdayContacts();
      if (!res.ok) {
        setImportError(res.reason === 'denied' ? t('birthdays.importContactsDenied') : t('birthdays.importError'));
        return;
      }
      if (!res.contacts.length) {
        setImportCandidates(null);
        setImportError(t('birthdays.importEmpty'));
        return;
      }
      setImportCandidates(res.contacts);
    } catch {
      setImportError(t('birthdays.importError'));
    } finally {
      setImportBusy(false);
    }
  };

  const applyBirthdayImport = () => {
    if (!importPlan) return;
    const now = Date.now();
    for (const item of importPlan.toAdd) {
      upsert({
        id: uid(),
        name: item.name,
        month: item.month,
        day: item.day,
        ...(item.year ? { year: item.year } : {}),
        createdAt: now,
      });
    }
    for (const enrich of importPlan.toEnrichYear) {
      const existing = birthdays.find((b) => b.id === enrich.id);
      if (existing) upsert({ ...existing, year: enrich.year });
    }
    const added = importPlan.toAdd.length + importPlan.toEnrichYear.length;
    setImportOpen(false);
    setImportCandidates(null);
    setImportError(null);
    if (added > 0) {
      playSound('eventSaved');
      haptic('tap');
      setToast({ message: t('birthdays.importDone', { n: added }) });
    }
  };

  const upcomingAll = useMemo(() => sortBirthdaysUpcoming(birthdays, today), [birthdays, today]);

  const trimmedQuery = query.trim().toLowerCase();
  const filteredUpcoming = useMemo(() => {
    if (!trimmedQuery) return upcomingAll;
    return upcomingAll.filter(
      ({ birthday }) =>
        birthday.name.toLowerCase().includes(trimmedQuery) ||
        (birthday.notes ?? '').toLowerCase().includes(trimmedQuery) ||
        (birthday.group ? t(`birthdays.groups.${birthday.group}`).toLowerCase().includes(trimmedQuery) : false),
    );
  }, [upcomingAll, trimmedQuery]);

  const filteredBirthdays = useMemo(() => filteredUpcoming.map((x) => x.birthday), [filteredUpcoming]);

  const showSpotlight = activeView === 'upcoming' && !trimmedQuery && filteredUpcoming.length > 0;
  const hero = showSpotlight ? filteredUpcoming[0] : null;
  const firstDay = useMemo(
    () => (hero ? filteredUpcoming.filter((item) => item.daysUntil === hero.daysUntil) : []),
    [hero, filteredUpcoming],
  );
  const heroParty = hero && upcomingCelebration(hero.birthday, today);
  const restUpcoming = useMemo(() => filteredUpcoming.slice(firstDay.length), [firstDay, filteredUpcoming]);

  const detailItem = detail && birthdays.find((b) => b.id === detail.id);

  const tabOptions = useMemo(
    () =>
      visibleFeatures.map((id) => ({
        id,
        label: id === 'upcoming' ? t('birthdays.viewUpcoming') : t('birthdays.viewYear'),
      })),
    [visibleFeatures],
  );

  return (
    <div className="bday-mod">
      <input hidden ref={vcfRef} type="file" accept=".vcf,text/vcard,text/x-vcard" onChange={onVcfFile} />
      <WappToolbar<BirthdayFeatureId>
        tabs={tabOptions}
        value={activeView}
        ariaLabel={t('birthdays.defaultViewLabel')}
        onChange={setView}
        search={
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
        }
        secondary={
          <button
            type="button"
            className="btn"
            onClick={() => {
              haptic('tap');
              setImportCandidates(null);
              setImportError(null);
              setImportOpen(true);
            }}
          >
            {t('birthdays.importBtn')}
          </button>
        }
        primary={{
          label: t('calendar.birthdays.addBtn'),
          icon: 'wappPlus',
          onClick: () => {
            haptic('tap');
            setEditing({ b: newBirthday(today), isNew: true });
          },
        }}
      />

      {toast && (
        <OverlayToast tone={toast.error ? 'warn' : 'ok'} onClose={() => setToast(null)}>
          {toast.message}
        </OverlayToast>
      )}

      <div className="bday-scroll" ref={scrollRef}>
        {birthdays.length === 0 ? (
          <div className="bday-empty">
            <span className="bday-empty-icon" aria-hidden>
              🎂
            </span>
            <h3>{t('birthdays.emptyTitle')}</h3>
            <p className="muted">{t('birthdays.emptyHint')}</p>
            <div className="bday-empty-actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setImportCandidates(null);
                  setImportError(null);
                  setImportOpen(true);
                }}
              >
                {t('birthdays.importBtn')}
              </button>
            </div>
          </div>
        ) : filteredUpcoming.length === 0 ? (
          <p className="muted bday-no-match">{t('birthdays.noMatches')}</p>
        ) : activeView === 'upcoming' ? (
          <div className="bday-upcoming-wrap">
            {hero && firstDay.length > 1 ? (
              <section className="bday-shared">
                <h3>
                  🎉 {countdownLabel(hero.daysUntil)} · {firstDay.length}{' '}
                  <small>{fmt(hero.date, { day: 'numeric', month: 'long', year: 'numeric' })}</small>
                </h3>
                {firstDay.map((item) => (
                  <BirthdayCard
                    key={item.birthday.id}
                    item={item}
                    member={item.birthday.memberId ? memberById.get(item.birthday.memberId) : undefined}
                    pet={item.birthday.petId ? petById.get(item.birthday.petId) : undefined}
                    hideGifts={Boolean(deviceMemberId && item.birthday.memberId === deviceMemberId)}
                    shared
                    today={today}
                    onOpen={() => {
                      haptic('tap');
                      setDetail({ id: item.birthday.id });
                    }}
                  />
                ))}
              </section>
            ) : (
              hero &&
              (() => {
                const hideHeroGifts = Boolean(deviceMemberId && hero.birthday.memberId === deviceMemberId);
                const gifts = hideHeroGifts ? [] : (hero.birthday.gifts ?? []);
                const boughtCount = gifts.filter((g) => g.status === 'bought').length;
                const wrappedCount = gifts.filter((g) => g.status === 'wrapped').length;
                const giftStatusParts: string[] = [];
                if (boughtCount > 0) giftStatusParts.push(`${boughtCount} ${t('birthdays.giftStatus.bought')}`);
                if (wrappedCount > 0) giftStatusParts.push(`${wrappedCount} ${t('birthdays.giftStatus.wrapped')}`);
                const heroShowYear = hero.date.getFullYear() !== today.getFullYear();
                const partyTime = heroParty?.startTime
                  ? heroParty.endTime
                    ? `${heroParty.startTime}–${heroParty.endTime}`
                    : heroParty.startTime
                  : undefined;

                const heroMember = hero.birthday.memberId ? memberById.get(hero.birthday.memberId) : undefined;
                const heroPet = hero.birthday.petId ? petById.get(hero.birthday.petId) : undefined;

                return (
                  <section className="bday-hero-sec" aria-label={hero.isToday ? t('birthdays.heroToday') : t('birthdays.heroNext')}>
                    <button
                      type="button"
                      className={`bday-hero ${hero.isToday ? 'today' : ''}`}
                      onClick={() => {
                        haptic('tap');
                        setDetail({ id: hero.birthday.id });
                      }}
                    >
                      <div className="bday-hero-main">
                        <span className={`bday-hero-orb ${heroMember ? 'has-avatar' : ''}`} aria-hidden>
                          {heroMember ? (
                            <Avatar member={heroMember} size={58} ring={false} />
                          ) : heroPet ? (
                            heroPet.icon
                          ) : hero.isToday ? (
                            '🎉'
                          ) : (
                            '🎂'
                          )}
                        </span>
                        <div className="bday-hero-body">
                          <span className="bday-hero-kicker">{hero.isToday ? t('birthdays.heroToday') : t('birthdays.heroNext')}</span>
                          <strong className="bday-hero-name">
                            {hero.birthday.name}
                            {hero.age !== undefined && (
                              <span className="bday-hero-age"> · {t('birthdays.turnsAge', { age: hero.age })}</span>
                            )}
                          </strong>
                          <span className="bday-hero-sub">
                            {fmt(hero.date, {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'long',
                              ...(heroShowYear ? { year: 'numeric' as const } : {}),
                            })}
                          </span>
                          {(hero.birthday.group || hero.isMilestone) && (
                            <div className="bday-card-meta">
                              {hero.birthday.group && (
                                <span className="bday-tag bday-type-pill">{t(`birthdays.groups.${hero.birthday.group}`)}</span>
                              )}
                              {hero.isMilestone && <span className="bday-tag milestone">✨ {t('birthdays.milestone')}</span>}
                            </div>
                          )}
                        </div>
                        <span className="bday-hero-count">{countdownLabel(hero.daysUntil)}</span>
                      </div>

                      <div className="bday-hero-details">
                        {!hideHeroGifts && (
                          <div className="bday-hero-detail">
                            <span className="bday-hero-detail-k">🎁 {t('birthdays.giftsHeading')}</span>
                            <span className="bday-hero-detail-v">
                              {gifts.length > 0 ? (
                                <>
                                  <strong>{t('birthdays.giftCount', { n: gifts.length })}</strong>
                                  {giftStatusParts.length > 0 && <span className="muted"> · {giftStatusParts.join(' · ')}</span>}
                                </>
                              ) : (
                                <span className="muted">{t('birthdays.noGifts')}</span>
                              )}
                            </span>
                          </div>
                        )}

                        {heroParty && (
                          <div className="bday-hero-detail">
                            <span className="bday-hero-detail-k">🎉 {t('birthdays.celebrationHeading')}</span>
                            <span className="bday-hero-detail-v">
                              <strong>
                                {formatCelebrationDate(heroParty.date)}
                                {partyTime ? ` · ${partyTime}` : ''}
                              </strong>
                              {heroParty.location && <span className="muted"> · {heroParty.location}</span>}
                            </span>
                          </div>
                        )}

                        {hero.birthday.notes && (
                          <div className="bday-hero-detail">
                            <span className="bday-hero-detail-k">📝 {t('calendar.local.notesLabel')}</span>
                            <span className="bday-hero-detail-v bday-hero-note">{hero.birthday.notes}</span>
                          </div>
                        )}
                      </div>
                    </button>
                  </section>
                );
              })()
            )}

            {restUpcoming.length > 0 && (
              <section className="bday-upcoming-list" aria-label={t('birthdays.upcomingTitle')}>
                <div className="bday-grid">
                  {restUpcoming.map((item) => (
                    <BirthdayCard
                      key={item.birthday.id}
                      item={item}
                      member={item.birthday.memberId ? memberById.get(item.birthday.memberId) : undefined}
                      pet={item.birthday.petId ? petById.get(item.birthday.petId) : undefined}
                      hideGifts={Boolean(deviceMemberId && item.birthday.memberId === deviceMemberId)}
                      today={today}
                      onOpen={() => {
                        haptic('tap');
                        setDetail({ id: item.birthday.id });
                      }}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <BirthdayYearCalendar
            year={calendarYear}
            today={today}
            weekStartsOn={appSettings.weekStartsOn}
            birthdays={filteredBirthdays}
            memberById={memberById}
            petById={petById}
            onYearChange={setCalendarYear}
            onSelectBirthday={(id) => {
              haptic('tap');
              setDetail({ id, year: calendarYear });
            }}
            onPickDay={(date, entries) => {
              haptic('tap');
              if (entries.length === 1) {
                setDetail({ id: entries[0].birthday.id, year: calendarYear });
              } else if (entries.length > 1) {
                setDayPicker({ date, entries });
              }
            }}
          />
        )}
      </div>

      {dayPicker && (
        <Modal onClose={() => setDayPicker(null)} label={fmt(dayPicker.date, { day: 'numeric', month: 'long' })}>
          <div className="modal bday-day-modal">
            <div className="bday-detail-head">
              <div className="bday-detail-title">
                <h2>🎂 {fmt(dayPicker.date, { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
              </div>
              <button
                type="button"
                className="icon-btn bday-detail-close"
                aria-label={t('common.close')}
                onClick={() => setDayPicker(null)}
              >
                ✕
              </button>
            </div>
            <div className="bday-day-list">
              {dayPicker.entries.map(({ birthday, age }) => (
                <button
                  key={birthday.id}
                  type="button"
                  className="bday-day-row"
                  onClick={() => {
                    haptic('tap');
                    setDayPicker(null);
                    setDetail({ id: birthday.id, year: dayPicker.date.getFullYear() });
                  }}
                >
                  <div className="bday-day-row-main">
                    <strong>{birthday.name}</strong>
                    {age !== undefined && (
                      <span className="muted small">
                        {t(dayPicker.date < today ? 'birthdays.turnedAge' : 'birthdays.turnsAge', { age })}
                      </span>
                    )}
                  </div>
                  {birthday.group && <span className="bday-tag bday-type-pill">{t(`birthdays.groups.${birthday.group}`)}</span>}
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {detailItem && (
        <BirthdayDetailModal
          birthday={detailItem}
          member={detailItem.memberId ? memberById.get(detailItem.memberId) : undefined}
          pet={detailItem.petId ? petById.get(detailItem.petId) : undefined}
          hideGifts={Boolean(deviceMemberId && detailItem.memberId === deviceMemberId)}
          today={today}
          year={detail.year}
          onClose={() => setDetail(null)}
          onEdit={() => {
            setEditing({ b: detailItem, isNew: false });
            setDetail(null);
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
        />
      )}

      {importOpen && (
        <Modal
          onClose={() => {
            setImportOpen(false);
            setImportCandidates(null);
            setImportError(null);
          }}
          label={t('birthdays.importTitle')}
        >
          <div className="modal event-editor bday-import-modal">
            <div className="event-editor-head">
              <h2>{t('birthdays.importTitle')}</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label={t('common.close')}
                onClick={() => {
                  setImportOpen(false);
                  setImportCandidates(null);
                  setImportError(null);
                }}
              >
                ✕
              </button>
            </div>
            <div className="event-editor-body">
              <p className="muted small">{t('birthdays.importHint')}</p>
              <div className="bday-import-sources">
                <button type="button" className="btn" onClick={() => vcfRef.current?.click()}>
                  {t('birthdays.importVcfBtn')}
                </button>
                {capabilities.nativeContacts && (
                  <button type="button" className="btn" disabled={importBusy} onClick={() => void loadAndroidContacts()}>
                    {importBusy ? t('birthdays.importLoading') : t('birthdays.importContactsBtn')}
                  </button>
                )}
              </div>
              {importError && (
                <p className="bday-import-err" role="alert">
                  {importError}
                </p>
              )}
              {importPlan && (
                <div className="bday-import-preview">
                  <p className="small" role="status">
                    {t('birthdays.importSummary', {
                      added: importPlan.toAdd.length + importPlan.toEnrichYear.length,
                      skipped: importPlan.skipped,
                    })}
                  </p>
                  {importPlan.toAdd.length > 0 && (
                    <ul className="bday-import-list">
                      {importPlan.toAdd.slice(0, 12).map((item) => (
                        <li key={`${item.name}-${item.month}-${item.day}`}>
                          <strong>{item.name}</strong>
                          <span className="muted small">
                            {fmt(new Date(item.year ?? 2000, item.month - 1, item.day), {
                              day: 'numeric',
                              month: 'short',
                              ...(item.year ? { year: 'numeric' } : {}),
                            })}
                          </span>
                        </li>
                      ))}
                      {importPlan.toAdd.length > 12 && <li className="muted small">+{importPlan.toAdd.length - 12} …</li>}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <div className="event-editor-foot">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setImportOpen(false);
                  setImportCandidates(null);
                  setImportError(null);
                }}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={!importPlan || importPlan.toAdd.length + importPlan.toEnrichYear.length === 0}
                onClick={applyBirthdayImport}
              >
                {t('birthdays.importConfirmBtn')}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {editing && (
        <BirthdayEditor
          initial={editing.b}
          stale={!editing.isNew && !birthdays.includes(editing.b)}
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

function BirthdayYearCalendar({
  year,
  today,
  weekStartsOn,
  birthdays,
  memberById,
  petById,
  onYearChange,
  onSelectBirthday,
  onPickDay,
}: {
  year: number;
  today: Date;
  weekStartsOn: 0 | 1;
  birthdays: readonly Birthday[];
  memberById: ReadonlyMap<string, Member>;
  petById: ReadonlyMap<string, PetLookupEntry>;
  onYearChange: (year: number) => void;
  onSelectBirthday: (id: string) => void;
  onPickDay: (date: Date, entries: YearDayBirthday[]) => void;
}) {
  const byDay = useMemo(() => birthdaysInYearByDay(birthdays, year), [birthdays, year]);
  const weekdays = useMemo(() => weekdayNames(weekStartsOn, 'narrow'), [weekStartsOn]);
  const currentYear = today.getFullYear();
  const [gridOpen, setGridOpen] = useState(false);
  const monthTargets = useRef<(HTMLButtonElement | null)[]>([]);

  const yearEntries = useMemo(() => {
    const rows: { date: Date; birthday: Birthday; age?: number; isToday: boolean; isMilestone: boolean; isPast: boolean }[] = [];
    const todayMs = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    for (const [key, entries] of byDay.entries()) {
      const [y, m, d] = key.split('-').map(Number);
      const date = new Date(y, m - 1, d);
      const isToday = isSameDay(date, today);
      const isPast = date.getTime() < todayMs;
      for (const e of entries) {
        const isMilestone = e.age !== undefined && (e.age === 18 || (e.age >= 10 && e.age % 10 === 0));
        rows.push({ date, birthday: e.birthday, age: e.age, isToday, isMilestone, isPast });
      }
    }
    rows.sort((a, b) => a.date.getTime() - b.date.getTime() || a.birthday.name.localeCompare(b.birthday.name));
    return rows;
  }, [byDay, today]);

  return (
    <div className="bday-ycal">
      <div className="bday-ycal-bar">
        <div className="bday-ycal-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label={String(year - 1)}
            onClick={() => {
              haptic('tap');
              onYearChange(year - 1);
            }}
          >
            ‹
          </button>
          <strong className="bday-ycal-year">{year}</strong>
          <button
            type="button"
            className="icon-btn"
            aria-label={String(year + 1)}
            onClick={() => {
              haptic('tap');
              onYearChange(year + 1);
            }}
          >
            ›
          </button>
          {year !== currentYear && (
            <button
              type="button"
              className="btn small"
              onClick={() => {
                haptic('tap');
                onYearChange(currentYear);
              }}
            >
              {currentYear}
            </button>
          )}
        </div>
        <span className="bday-ycal-legend">
          <span className="bday-ycal-swatch" aria-hidden />
          <span>{t('birthdays.yearLegend')}</span>
        </span>
      </div>

      <div className="bday-month-links">
        {Array.from({ length: 12 }, (_, m) => {
          const count = yearEntries.filter((row) => row.date.getMonth() === m).length;
          return (
            <button
              type="button"
              className="btn"
              key={m}
              disabled={!count}
              onClick={() => {
                const target = monthTargets.current[m];
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({ block: 'start' });
              }}
            >
              {fmt(new Date(year, m, 1), { month: 'short' })} <strong>{count}</strong>
            </button>
          );
        })}
      </div>
      <div className={`bday-ycal-split ${yearEntries.length > 0 ? 'has-side' : ''} ${gridOpen ? 'expanded' : ''}`}>
        <button type="button" className="btn bday-grid-toggle" aria-expanded={gridOpen} onClick={() => setGridOpen(!gridOpen)}>
          {t('birthdays.monthGrid')} {gridOpen ? '▴' : '▾'}
        </button>
        <div className="bday-ycal-grid">
          {Array.from({ length: 12 }, (_, m) => {
            const first = new Date(year, m, 1);
            const gridStart = startOfWeek(first, weekStartsOn);
            const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
            // Trim trailing empty week row if all 7 cells belong to the next month
            const shownDays = days[35].getMonth() !== m ? days.slice(0, 35) : days;
            const isCurrentMonth = year === currentYear && today.getMonth() === m;
            let monthCount = 0;
            for (const d of shownDays) {
              if (d.getMonth() === m) {
                monthCount += byDay.get(`${year}-${m + 1}-${d.getDate()}`)?.length ?? 0;
              }
            }

            return (
              <section key={m} className={`bday-ycal-month ${isCurrentMonth ? 'current' : ''}`}>
                <header className="bday-ycal-mhead">
                  <h4>{fmt(first, { month: 'long' })}</h4>
                  {monthCount > 0 && <span className="bday-ycal-mcount">{monthCount}</span>}
                </header>
                <div className="bday-ycal-days">
                  {weekdays.map((wd, idx) => (
                    <span key={`w-${idx}`} className="bday-ycal-wd">
                      {wd}
                    </span>
                  ))}
                  {shownDays.map((d) => {
                    if (d.getMonth() !== m) return <span key={d.toISOString()} className="bday-ycal-pad" aria-hidden />;
                    const key = `${year}-${m + 1}-${d.getDate()}`;
                    const entries = byDay.get(key);
                    const isToday = isSameDay(d, today);
                    if (entries && entries.length > 0) {
                      const label = entries
                        .map((e) => (e.age !== undefined ? `${e.birthday.name} (${e.age})` : e.birthday.name))
                        .join(', ');
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`bday-ycal-day has-bday ${isToday ? 'today' : ''} ${entries.length > 1 ? 'multi' : ''}`}
                          title={label}
                          aria-label={`${fmt(d, { day: 'numeric', month: 'long' })}: ${label}`}
                          onClick={() => onPickDay(d, entries)}
                        >
                          <span>{d.getDate()}</span>
                        </button>
                      );
                    }
                    return (
                      <span key={key} className={`bday-ycal-day ${isToday ? 'today' : ''}`}>
                        {d.getDate()}
                      </span>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {yearEntries.length > 0 && (
          <aside className="bday-ycal-side" aria-label={t('birthdays.yearListTitle', { year })}>
            <div className="bday-ycal-side-head">
              <h3>🎂 {t('birthdays.yearListTitle', { year })}</h3>
              <span className="bday-month-count">{yearEntries.length}</span>
            </div>
            <ul className="bday-ycal-list">
              {yearEntries.map(({ date, birthday, age, isToday, isMilestone, isPast }, index) => (
                <li key={birthday.id}>
                  <button
                    type="button"
                    className={`bday-ycal-list-row ${isToday ? 'today' : ''} ${isPast ? 'past' : ''}`}
                    ref={
                      yearEntries[index - 1]?.date.getMonth() !== date.getMonth()
                        ? (node) => {
                            monthTargets.current[date.getMonth()] = node;
                          }
                        : undefined
                    }
                    onClick={() => onSelectBirthday(birthday.id)}
                  >
                    <span className="bday-ycal-list-date">{fmt(date, { day: 'numeric', month: 'short' })}</span>
                    <span className="bday-ycal-list-main">
                      <strong className="bday-name-inline">
                        {birthday.memberId && memberById.get(birthday.memberId) && (
                          <Avatar member={memberById.get(birthday.memberId)!} size={20} ring={false} />
                        )}
                        {birthday.petId && petById.get(birthday.petId) && <span aria-hidden>{petById.get(birthday.petId)!.icon}</span>}
                        <span>{birthday.name}</span>
                      </strong>
                      {(age !== undefined || isMilestone) && (
                        <span className="muted small">
                          {age !== undefined && t(isPast ? 'birthdays.turnedAge' : 'birthdays.turnsAge', { age })}
                          {isMilestone && ' · ✨'}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </div>
  );
}

function BirthdayCard({
  item,
  member,
  pet,
  onOpen,
  today,
  shared = false,
  hideGifts = false,
}: {
  item: UpcomingBirthday;
  member?: Member;
  pet?: PetLookupEntry;
  onOpen: () => void;
  today: Date;
  shared?: boolean;
  hideGifts?: boolean;
}) {
  const { birthday, date, daysUntil, age, isToday, isMilestone } = item;
  const giftCount = hideGifts ? 0 : (birthday.gifts?.length ?? 0);
  const party = upcomingCelebration(birthday, today);
  const hasMeta = Boolean(birthday.group || isMilestone || giftCount > 0 || party);
  const nextYear = date.getFullYear() !== today.getFullYear();
  const shortMonth = fmt(date, { month: 'short' }).replace(/\.$/, '');
  return (
    <button type="button" className={`bday-card ${isToday ? 'today' : ''} ${isMilestone ? 'milestone' : ''}`} onClick={onOpen}>
      <div className="bday-card-top">
        {!shared && (
          <span className={`bday-card-cal ${isToday ? 'today' : daysUntil <= 7 ? 'soon' : ''}`} aria-hidden>
            <strong className="bday-card-cal-day">{date.getDate()}</strong>
            <span className="bday-card-cal-mon">{shortMonth}</span>
            {nextYear && <span className="bday-card-cal-yr">{date.getFullYear()}</span>}
          </span>
        )}
        <div className="bday-card-name-wrap">
          <strong className="bday-card-name bday-name-inline">
            {member && <Avatar member={member} size={22} ring={false} />}
            {!member && pet && <span aria-hidden>{pet.icon}</span>}
            <span>{birthday.name}</span>
          </strong>
          {!shared && (
            <span className="bday-card-date">
              {fmt(date, { weekday: 'short', day: 'numeric', month: 'long' })}
              {age !== undefined && ` · ${t('birthdays.turnsAge', { age })}`}
            </span>
          )}
        </div>
        {shared ? (
          age !== undefined && <strong>{t('birthdays.turnsAge', { age })}</strong>
        ) : (
          <span className={`bday-pill ${isToday ? 'today' : daysUntil <= 7 ? 'soon' : ''}`}>{countdownLabel(daysUntil)}</span>
        )}
      </div>

      {hasMeta && (
        <div className="bday-card-meta">
          {birthday.group && <span className="bday-tag bday-type-pill">{t(`birthdays.groups.${birthday.group}`)}</span>}
          {isMilestone && <span className="bday-tag milestone">✨ {t('birthdays.milestone')}</span>}
          {giftCount > 0 && <span className="bday-tag">🎁 {t('birthdays.giftCount', { n: giftCount })}</span>}
          {party && (
            <span className="bday-tag party">
              🎉 {formatCelebrationDate(party.date)}
              {party.startTime ? ` · ${party.startTime}` : ''}
            </span>
          )}
        </div>
      )}
    </button>
  );
}

function BirthdayDetailModal({
  birthday,
  member,
  pet,
  today,
  onClose,
  onEdit,
  onAddGift,
  onCycleGift,
  year,
  hideGifts = false,
}: {
  birthday: Birthday;
  member?: Member;
  pet?: PetLookupEntry;
  today: Date;
  onClose: () => void;
  onEdit: () => void;
  onAddGift: (title: string, price?: string) => void;
  onCycleGift: (giftId: string) => void;
  year?: number;
  hideGifts?: boolean;
}) {
  const info = nextBirthdayInfo(birthday, today, year);
  const past = info.daysUntil < 0;
  const [portal, setPortal] = useState<HTMLDivElement | null>(null);
  const [notice, setNotice] = useState<{ message: string; undo?: () => boolean } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 8000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  function changeGift(id: string, archive = false) {
    const undo = changeGiftWithUndo(birthday, id, archive ? today.getFullYear() : undefined);
    if (undo && archive) playSound('eventSaved');
    setNotice({ message: !undo ? t('birthdays.changed') : t(archive ? 'birthdays.archived' : 'birthdays.removed'), undo });
  }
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
      <div className="modal bday-detail" ref={setPortal}>
        {notice && portal && (
          <OverlayToast
            portalTarget={portal}
            tone={notice.undo ? 'ok' : 'warn'}
            onClose={() => setNotice(null)}
            action={
              notice.undo && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setNotice(notice.undo?.() ? null : { message: t('birthdays.changed') })}
                >
                  {t('common.undo')}
                </button>
              )
            }
          >
            {notice.message}
          </OverlayToast>
        )}
        <div className="bday-detail-head">
          <div className="bday-detail-title">
            <h2 className="bday-name-inline">
              {member ? <Avatar member={member} size={34} ring={false} /> : <span aria-hidden>{pet ? pet.icon : '🎂'}</span>}
              <span>{birthday.name}</span>
            </h2>
            <p className="bday-detail-sub muted">
              {fmt(info.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              {info.age !== undefined && ` · ${t(past ? 'birthdays.turnedAge' : 'birthdays.turnsAge', { age: info.age })}`}
            </p>
            <div className="bday-detail-badges">
              <span className={`bday-pill ${info.isToday ? 'today' : !past && info.daysUntil <= 7 ? 'soon' : ''}`}>
                {past ? t('birthdays.past') : countdownLabel(info.daysUntil)}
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
                {!upcomingCelebration(birthday, today) && ` · ${t('birthdays.past')}`}
                {cel.startTime && ` · ${cel.startTime}${cel.endTime ? ` – ${cel.endTime}` : ''}`}
                {cel.location && ` · 📍 ${cel.location}`}
              </p>
              {cel.note && <p className="muted small">{cel.note}</p>}
            </div>
          )}

          {!hideGifts && (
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
                            onClick={() => changeGift(g.id, true)}
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            className="icon-btn bday-gift-act"
                            title={t('common.delete')}
                            aria-label={t('common.delete')}
                            onClick={() => changeGift(g.id)}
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
          )}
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
