import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { t } from '../i18n';
import { fmt, fmtTime } from '../lib/dates';
import { usePilot } from '../lib/familyPilot';
import { isTooLarge, publishNow } from '../lib/sharedCalendarPublisher';
import {
  calendarShares,
  ownShareIds,
  removeShared,
  sharedCalendars,
  sharedIndex,
  startSharing,
  stopSharing,
  subscribeShared,
  type CalendarKey,
} from '../lib/sharedCalendarStore';
import { headId, type SharedCalendar } from '../lib/sharedCalendars';
import { useStore } from '../store';
import { Group, Row, Switch } from './controls';
import { needsNewRules } from './familyConnectionFlow';

const when = (ms: number) => `${fmt(new Date(ms), { day: 'numeric', month: 'numeric' })}, ${fmtTime(new Date(ms))}`;

const useShares = () => useSyncExternalStore(calendarShares.subscribe, calendarShares.get);
export const useIsShared = (key: CalendarKey) => Boolean(useShares().active[key]);

function usePeople(memberIds: readonly string[]): string {
  const { memberById } = useStore();
  return memberIds
    .map((id) => memberById.get(id)?.name)
    .filter(Boolean)
    .join(', ');
}

function useFamilyAccess() {
  const s = usePilot();
  return {
    connected: Boolean(s.joined && s.role),
    canWrite: s.role === 'admin' || s.role === 'editor',
    oldRules: Boolean(s.domainSync?.issues.some(needsNewRules)),
  };
}

/** Asked before anything becomes readable for the family, also when "busy only" is switched off later. */
function AskShare({
  title,
  confirmLabel,
  people,
  busyOnly,
  phone,
  onConfirm,
  onClose,
}: {
  title: string;
  confirmLabel: string;
  people?: string;
  busyOnly: boolean;
  phone: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <ConfirmDialog title={title} confirmLabel={confirmLabel} onConfirm={onConfirm} onClose={onClose}>
      {people && <p>{t(busyOnly ? 'settings.calendars.shareAskBusy' : 'settings.calendars.shareAskPeople', { names: people })}</p>}
      <p>{t(busyOnly ? 'settings.calendars.shareAskWhoBusy' : 'settings.calendars.shareAskWho')}</p>
      <p>
        {t('settings.calendars.shareAskOpen')} {!phone && t('settings.calendars.shareAskTablet')}
      </p>
    </ConfirmDialog>
  );
}

/** "Share with family" at one calendar. Hidden without a family connection. */
export function ShareCalendar({
  shareKey,
  name,
  memberIds,
  busyOnly,
  paused = false,
  phone = false,
}: {
  shareKey: CalendarKey;
  name: string;
  memberIds: readonly string[];
  busyOnly: boolean;
  paused?: boolean;
  /** calendar of this phone, there is no link that could be moved to the tablet */
  phone?: boolean;
}) {
  const shares = useShares();
  const records = useSyncExternalStore(sharedCalendars.subscribe, sharedCalendars.get);
  const ready = useSyncExternalStore(sharedCalendars.subscribe, sharedCalendars.isReady);
  const { connected, canWrite, oldRules } = useFamilyAccess();
  const people = usePeople(memberIds);
  const [ask, setAsk] = useState<'start' | 'end' | null>(null);
  if (!connected) return null;

  const share = shares.active[shareKey];
  const head = share ? records[headId(share)] : undefined;
  let blocked: string | null = null;
  if (!canWrite) blocked = t('settings.calendars.shareReader');
  else if (oldRules) blocked = t('settings.calendars.shareRules');
  else if (!share && !people) blocked = t('settings.calendars.sharePerson');
  else if (!share && paused) blocked = t('settings.calendars.sharePaused');
  else if (!share && !ready) blocked = t('settings.calendars.shareConnecting');

  let hint = t('settings.calendars.shareOff');
  if (share && head?.kind === 'calendar')
    hint = t(head.status === 'error' ? 'settings.calendars.shareError' : 'settings.calendars.shareOn', { time: when(head.loadedAt) });
  else if (share) hint = t('settings.calendars.shareWaiting');
  else if (Object.values(shares.removing).includes(shareKey)) hint = t('settings.calendars.shareRemoving');
  else if (isTooLarge(shareKey)) hint = t('settings.calendars.shareTooLarge');
  else if (shares.ended.includes(shareKey)) hint = t('settings.calendars.shareEnded');

  return (
    <>
      <Row label={t('settings.calendars.share')} hint={blocked ?? hint}>
        <Switch
          checked={Boolean(share)}
          disabled={blocked !== null}
          onChange={(on) => setAsk(on ? 'start' : 'end')}
          label={`${name}: ${t('settings.calendars.share')}`}
        />
      </Row>
      {ask === 'start' && (
        <AskShare
          title={t('settings.calendars.shareAskTitle', { name })}
          confirmLabel={t('settings.calendars.shareConfirm')}
          people={people}
          busyOnly={busyOnly}
          phone={phone}
          onConfirm={() => {
            startSharing(shareKey);
            publishNow(shareKey);
            setAsk(null);
          }}
          onClose={() => setAsk(null)}
        />
      )}
      {ask === 'end' && (
        <ConfirmDialog
          title={t('settings.calendars.shareEndTitle', { name })}
          confirmLabel={t('settings.calendars.shareEndConfirm')}
          onConfirm={() => {
            stopSharing(shareKey);
            setAsk(null);
          }}
          onClose={() => setAsk(null)}
        >
          <p>{t('settings.calendars.shareEndBody')}</p>
          <p className="muted">{t('settings.calendars.shareEndOffline')}</p>
        </ConfirmDialog>
      )}
    </>
  );
}

/** Shows only "busy" instead of details. Showing the details of a shared calendar again has to be confirmed. */
export function BusyOnly({
  name,
  shareKey,
  busyOnly,
  onChange,
}: {
  name: string;
  shareKey: CalendarKey;
  busyOnly: boolean;
  onChange: (busyOnly: boolean) => void;
}) {
  const shared = useIsShared(shareKey);
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button
        type="button"
        className={`chip ${busyOnly ? 'on' : ''}`}
        aria-pressed={busyOnly}
        title={t('settings.calendars.busyOnlyHint')}
        onClick={() => (busyOnly && shared ? setAsk(true) : onChange(!busyOnly))}
      >
        {t('settings.calendars.busyOnlyBtn')}
      </button>
      {ask && (
        <ConfirmDialog
          title={t('settings.calendars.shareRevealTitle', { name })}
          confirmLabel={t('settings.calendars.shareRevealConfirm')}
          onConfirm={() => {
            onChange(false);
            setAsk(false);
          }}
          onClose={() => setAsk(false)}
        >
          <p>{t('settings.calendars.shareAskWho')}</p>
        </ConfirmDialog>
      )}
    </>
  );
}

function FamilyCalendarRow({ calendar, canRemove }: { calendar: SharedCalendar; canRemove: boolean }) {
  const people = usePeople(calendar.memberIds);
  const [ask, setAsk] = useState(false);
  const name = calendar.name || people || t('settings.calendars.defaultName');
  const hint: ReactNode[] = [
    people || t('settings.calendars.familyNoPerson'),
    t('settings.calendars.familyUpdated', { time: when(calendar.loadedAt) }),
  ];
  return (
    <Row label={name} hint={hint.join(' · ')}>
      {canRemove && (
        <button type="button" className="btn danger" aria-label={`${name}: ${t('common.remove')}`} onClick={() => setAsk(true)}>
          ✕
        </button>
      )}
      {ask && (
        <ConfirmDialog
          title={t('settings.calendars.familyRemoveTitle', { name })}
          confirmLabel={t('common.remove')}
          onConfirm={() => removeShared([calendar.id])}
          onClose={() => setAsk(false)}
        >
          <p>{t('settings.calendars.familyRemoveBody')}</p>
        </ConfirmDialog>
      )}
    </Row>
  );
}

/** Calendars other devices share, separate from the own ones. */
export function FamilyCalendars() {
  const { calendars: own } = useStore();
  const index = useSyncExternalStore(subscribeShared, sharedIndex);
  const mine = useSyncExternalStore(subscribeShared, ownShareIds);
  const { removing } = useShares();
  const { connected, canWrite } = useFamilyAccess();
  const list = index.calendars.filter((c) => !mine.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  // A deleted subscription has no row of its own any more that could show it.
  const deleted = Object.values(removing).some((key) => key.startsWith('ics:') && !own.some((c) => `ics:${c.id}` === key));
  if (!connected || (!list.length && !deleted)) return null;
  return (
    <Group
      title={t('settings.calendars.familyTitle')}
      note={deleted ? t('settings.calendars.familyRemoving') : t('settings.calendars.familyNote')}
    >
      {list.length > 0 && (
        <div className="set-card">
          {list.map((c) => (
            <FamilyCalendarRow key={c.id} calendar={c} canRemove={canWrite} />
          ))}
        </div>
      )}
    </Group>
  );
}
