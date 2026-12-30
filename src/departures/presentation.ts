import { t } from '../i18n';
import { dayKey, fmtTime } from '../lib/dates';
import { arrivalTarget, type LiveDeparture, type LiveJourney } from '../lib/departures';

export function atTime(date: Date, now: Date) {
  return dayKey(date) === dayKey(now) ? fmtTime(date) : `${t('common.tomorrow')} ${fmtTime(date)}`;
}

export function leaveIn(remaining: number) {
  return remaining ? t('departures.leaveIn', { n: remaining }) : t('departures.leaveNow');
}

/** The big number: time left at home. */
export function timeLeft(remaining: number) {
  return remaining ? t('departures.timeLeft', { n: remaining }) : t('departures.leaveNow');
}

export function isNoticeableDelay(dep: Pick<LiveDeparture, 'delayMin' | 'cancelled'>): boolean {
  return !dep.cancelled && dep.delayMin >= 3;
}

export function departureBaseInfo(dep: LiveDeparture, now: Date) {
  return [atTime(new Date(dep.when), now), dep.platform && `${t('departures.platformShort')} ${dep.platform}`].filter(Boolean).join(' · ');
}

export function departureDelayLabel(dep: LiveDeparture) {
  if (dep.cancelled) return '';
  return dep.delayMin ? `${dep.delayMin > 0 ? '+' : ''}${dep.delayMin}` : t(dep.realtime ? 'departures.realtime' : 'departures.planned');
}

export function departureTime(dep: LiveDeparture, now: Date) {
  const info = departureDelayLabel(dep);
  return [departureBaseInfo(dep, now), info].filter(Boolean).join(' · ');
}

export function journeyTime(journey: LiveJourney, now: Date) {
  return `${atTime(new Date(journey.departure), now)} → ${atTime(new Date(journey.arrival), now)}`;
}

export function journeyInfo(journey: LiveJourney) {
  const lines = journey.legs
    .map((leg) => (leg.walking ? t('departures.walkLeg') : leg.line))
    .filter(Boolean)
    .join(' › ');
  const timing = journey.delayMin
    ? `+${journey.delayMin}`
    : t(journey.legs.some((leg) => leg.realtime) ? 'departures.realtime' : 'departures.planned');
  return [
    lines,
    t('departures.walkShort', { n: journey.durationMin }),
    journey.transfers ? t('departures.transfers', { n: journey.transfers }) : t('departures.direct'),
    timing,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function roadEstimate(arriveBy: string | undefined, duration: number, now: Date) {
  const target = arrivalTarget(arriveBy, now);
  if (!target) return t('departures.etaAt', { time: atTime(new Date(now.getTime() + duration * 60_000), now) });
  const leave = new Date(target.getTime() - duration * 60_000);
  return leave < now ? t('departures.tooLate') : t('departures.estimate', { time: atTime(leave, now), target: atTime(target, now) });
}

export function feedNotice(state: { stale: boolean; updated?: number; loading?: boolean }) {
  if (state.stale) return state.updated ? t('departures.stale', { time: fmtTime(new Date(state.updated)) }) : t('departures.offlineHint');
  return state.loading && !state.updated ? t('common.loading') : null;
}

let target: string | undefined;
export function requestBoard(id: string) {
  target = id;
}
export function focusRequestedBoard() {
  if (!target) return;
  const card = document.getElementById(target);
  target = undefined;
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: 'nearest' });
}
