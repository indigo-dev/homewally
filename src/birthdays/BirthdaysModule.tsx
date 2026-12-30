import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { BirthdayEditor } from '../components/BirthdayEditor';
import { Modal } from '../components/Modal';
import { OverlayToast } from '../components/OverlayToast';
import { WappToolbar } from '../components/ViewTabs';
import { t, useLanguage } from '../i18n';
import {
  changeGiftWithUndo,
  giftAccess,
  missingMemory,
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
} from '../lib/birthdays';
import { useToday } from '../lib/clock';
import { fmt } from '../lib/dates';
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
import { BirthdayStage } from './BirthdayStage';
import { BirthdayYear } from './BirthdayYear';
import { countdownLabel, formatCelebrationDate } from './format';
import './birthdays.css';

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
  // After the last birthday of a year the next year is the interesting one.
  const [calendarYear, setCalendarYear] = useSessionState('birthdays:year', () =>
    (sortBirthdaysUpcoming(birthdays, today).at(0)?.date ?? today).getFullYear(),
  );
  const scrollRef = useSessionScroll<HTMLDivElement>(`birthdays:scroll:${activeView}`);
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

  const [picked, setPicked] = useState<{ id: string; age?: number } | null>(null);
  /** birthdays whose candles were blown out today */
  const [blown, setBlown] = useSessionState<string[]>('birthdays:blown', []);
  const stage = filteredUpcoming.find((item) => item.birthday.id === picked?.id) ?? filteredUpcoming.at(0);
  const sameDay = stage ? filteredUpcoming.filter((item) => item.daysUntil === stage.daysUntil) : [];
  const memory = useMemo(() => missingMemory(birthdays, today), [birthdays, today]);
  const stageRef = useRef<HTMLDivElement>(null);
  const show = (id: string, age?: number) => {
    haptic('tap');
    setPicked({ id, age });
    stageRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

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
          <div className="bday-now">
            {stage && (
              <div className="bday-now-main" ref={stageRef}>
                {sameDay.length > 1 && (
                  <div className="bday-same" role="group" aria-label={countdownLabel(stage.daysUntil)}>
                    {sameDay.map(({ birthday }) => (
                      <button
                        key={birthday.id}
                        type="button"
                        className="chip"
                        aria-pressed={birthday.id === stage.birthday.id}
                        onClick={() => show(birthday.id)}
                      >
                        {birthday.memberId && memberById.get(birthday.memberId) && (
                          <Avatar member={memberById.get(birthday.memberId)!} size={22} ring={false} />
                        )}
                        {birthday.name}
                      </button>
                    ))}
                  </div>
                )}
                <BirthdayStage
                  item={stage}
                  member={stage.birthday.memberId ? memberById.get(stage.birthday.memberId) : undefined}
                  pet={stage.birthday.petId ? petById.get(stage.birthday.petId) : undefined}
                  today={today}
                  blown={blown.includes(blownKey(stage))}
                  initialAge={picked?.age}
                  onBlown={(done) => setBlown((keys) => [...keys.filter((k) => k !== blownKey(stage)), ...(done ? [blownKey(stage)] : [])])}
                  onOpen={() => {
                    haptic('tap');
                    setDetail({ id: stage.birthday.id });
                  }}
                  onAddGift={(title) => addGift(stage.birthday.id, title)}
                  onSaved={(message) => setToast({ message })}
                />
              </div>
            )}
            <aside className="bday-next" aria-label={t('birthdays.upcomingTitle')}>
              <h3>{t('birthdays.upcomingTitle')}</h3>
              {memory && (
                <button type="button" className="bday-ask" onClick={() => show(memory.birthday.id, memory.age)}>
                  {t('birthdays.askMemory', { name: memory.birthday.name })}
                </button>
              )}
              <ul>
                {filteredUpcoming.map((item) => (
                  <li key={item.birthday.id}>
                    <NextRow
                      item={item}
                      member={item.birthday.memberId ? memberById.get(item.birthday.memberId) : undefined}
                      pet={item.birthday.petId ? petById.get(item.birthday.petId) : undefined}
                      active={item.birthday.id === stage?.birthday.id}
                      onShow={() => show(item.birthday.id)}
                    />
                  </li>
                ))}
              </ul>
            </aside>
          </div>
        ) : (
          <BirthdayYear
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
          />
        )}
      </div>

      {detailItem && (
        <BirthdayDetailModal
          birthday={detailItem}
          member={detailItem.memberId ? memberById.get(detailItem.memberId) : undefined}
          pet={detailItem.petId ? petById.get(detailItem.petId) : undefined}
          access={giftAccess(detailItem, deviceMemberId)}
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

const blownKey = (item: UpcomingBirthday) => `${item.birthday.id}:${item.date.getFullYear()}`;

function NextRow({
  item: { birthday, date, daysUntil, age, isMilestone },
  member,
  pet,
  active,
  onShow,
}: {
  item: UpcomingBirthday;
  member?: Member;
  pet?: PetLookupEntry;
  active: boolean;
  onShow: () => void;
}) {
  return (
    <button type="button" className="bday-next-row" aria-pressed={active} onClick={onShow}>
      {member ? (
        <Avatar member={member} size={36} ring={false} />
      ) : (
        <span className="bday-dot" aria-hidden>
          {pet?.icon}
        </span>
      )}
      <span className="bday-next-main">
        <strong>{birthday.name}</strong>
        <span className="muted">
          {fmt(date, { day: 'numeric', month: 'long' })}
          {age !== undefined && ` · ${t('birthdays.turnsAge', { age })}`}
          {isMilestone && ' ✨'}
        </span>
      </span>
      <span className="bday-next-when">{countdownLabel(daysUntil)}</span>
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
  access,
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
  access: ReturnType<typeof giftAccess>;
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

          {access !== 'hidden' && (
            <div className="bday-detail-box">
              <div className="bday-gifts-head">
                <span className="bday-detail-label">🎁 {t('birthdays.giftsHeading')}</span>
                <button type="button" className="btn small" onClick={() => setGiftsOpen((v) => !v)}>
                  {giftsOpen
                    ? t('birthdays.hideGifts')
                    : gifts.length > 0 && access === 'open'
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
