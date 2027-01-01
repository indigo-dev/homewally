import { lastOf } from '../lib/petPlace';
import { whenDone } from '../pets/format';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { atTime, roadEstimate } from '../departures/presentation';
import { useEvents } from '../lib/events';
import { proxyOf } from '../lib/icsFetch';
import { addDays, fmt, fmtTime, startOfDay } from '../lib/dates';
import { describe, useWeather, useWeatherSettings } from '../lib/weather';
import { BUILTIN, norm, useShopping } from '../lib/shopping';
import { usePinboardNotes } from '../lib/pinboard';
import { cleaningAssignee, cleaningMembers, cleaningStore, orderedCleaningTasks } from '../lib/cleaning';
import { reminderRows, scopedReminders, findReminderByQuery, parseYmd as parseReminderYmd, remindersStore } from '../lib/reminders';
import { findPetCareTaskByQuery, parsePetYmd, petCareRows, scopedPets, petsStore } from '../lib/pets';
import { bookedCareIds, healthDaysUntil, healthSettingsStore, healthStore, parseHealthYmd, vaccineStatus } from '../lib/health';
import { usePersisted } from '../lib/persisted';
import { useMiniApps } from '../modules/miniAppsStore';
import { isAnyModuleEnabled } from '../modules/registry';
import { schoolFreeReason, useLocalEvents } from '../lib/localEvents';
import { schoolHours, subjectMap } from '../lib/school';
import { useGamesSettings, useRecords } from '../games/store';
import { currentLeaderboard, formatRecordValue, spokenRecordValue } from '../games/leaderboard';
import {
  departuresStore,
  evaluateWalkStatus,
  fetchStopDepartures,
  fetchTransitJourneys,
  departureBoard,
  journeyBoard,
  scopedDepartures,
  type LiveDeparture,
  type LiveJourney,
} from '../lib/departures';
import { fetchRoadRoute, formatDistanceKm, trafficSecretsStore, type LiveRoadRoute } from '../lib/roadRouting';
import {
  EVERYONE,
  type CleaningQuestion,
  type EventsRequest,
  type HealthQuestion,
  type PetQuestion,
  type ReminderQuestion,
  type TimetableQuestion,
  type TodosQuestion,
  type WeatherRequest,
} from './command';
import { findMembers, healthVoiceMember, joinAnd, numberWord, whoOf } from './apply';
import { t } from '../i18n';

/* Answers to questions: they load their data like the modules do and speak once it is there. */

const fromYmd = (s: string) => new Date(`${s}T00:00`);

/** "heute", "morgen", "Freitag, 27. November" */
export function dayLabel(date: Date, now = new Date()): string {
  const diff = Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (diff === 0) return t('voice.today');
  if (diff === 1) return t('voice.tomorrow');
  if (diff === 2) return t('voice.dayAfter');
  if (diff === -1) return t('voice.yesterday');
  return fmt(date, { weekday: 'long', day: 'numeric', month: 'long' });
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** speaks a text once (also under StrictMode's double effects) */
function useSpeakOnce(text: string | null, speak: (t: string) => void) {
  const said = useRef(false);
  useEffect(() => {
    if (text && !said.current) {
      said.current = true;
      speak(text);
    }
  }, [text, speak]);
}

export function WeatherAnswer({ req, speak }: { req: WeatherRequest; speak: (t: string) => void }) {
  const { places } = useWeatherSettings();
  const place =
    (req.place && places.find((p) => norm(p.name).includes(norm(req.place!)) || norm(req.place!).includes(norm(p.name)))) || places[0];
  const { data, loading, error } = useWeather(place);
  const date = fromYmd(req.date);
  const day = data?.days.find((d) => d.date === req.date);
  const where = place && places.length > 1 ? t('voice.in', { place: place.name }) : '';

  let text: string | null = null;
  if (!place) text = t('voice.noPlace');
  else if (day) {
    const now = new Date();
    const today = req.date === data!.days[0]?.date;
    const current = today && data!.current ? t('voice.currently', { temp: Math.round(data!.current.temp) }) : '';
    const rain = day.rainProb >= 30 ? t('voice.rainRisk', { n: day.rainProb }) : '';
    text = t('voice.weatherLine', {
      day: cap(dayLabel(date, now)),
      where,
      text: describe(day.code).text,
      min: Math.round(day.min),
      max: Math.round(day.max),
      current,
      rain,
    });
  } else if (data) text = t('voice.noForecast', { day: dayLabel(date) });
  else if (error && !loading) text = error;
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer">
      <span className="voice-line-icon" aria-hidden>
        {day ? describe(day.code).icon : '⛅'}
      </span>
      <span>{text ?? t('voice.weatherLoading')}</span>
    </div>
  );
}

export function EventsAnswer({ req, speak }: { req: EventsRequest; speak: (t: string) => void }) {
  const { members, calendars, settings } = useStore();
  const range = useMemo(() => ({ start: fromYmd(req.from), end: addDays(fromYmd(req.to), 1) }), [req.from, req.to]);
  const { events, lastUpdated } = useEvents(range, members, calendars, proxyOf(settings), 0);
  const who = findMembers(members, req.members);
  const list = events.filter(
    (e) => e.end > range.start && e.start < range.end && (!who.length || e.memberIds.some((id) => who.some((m) => m.id === id))),
  );
  const oneDay = req.from === req.to;
  const span = oneDay ? dayLabel(range.start) : t('voice.spanTo', { from: dayLabel(range.start), to: dayLabel(fromYmd(req.to)) });
  const forWho = who.length ? t('voice.forWhom', { names: joinAnd(who.map((m) => m.name)) }) : '';
  const names = (ids: string[]) => members.filter((m) => ids.includes(m.id)).map((m) => m.name);

  const when = (e: (typeof list)[number]) =>
    `${oneDay ? '' : `${fmt(e.start, { weekday: 'short' })} `}${e.allDay ? t('common.allDay') : t('voice.clock', { time: fmtTime(e.start) })}`;

  let text: string | null = null;
  if (lastUpdated) {
    if (!list.length) text = t('voice.noEvents', { span: cap(span), who: forWho });
    else {
      const first = list.slice(0, 5).map((e) => `${when(e)} ${e.title}`);
      const more = list.length > 5 ? t('voice.andMore', { n: list.length - 5 }) : '';
      text = t('voice.eventsLine', { span: cap(span), who: forWho, list: first.join(', '), more });
    }
  }
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          📅
        </span>
        <span>
          {cap(span)}
          {forWho}
          {!lastUpdated ? t('voice.loading') : !list.length ? t('voice.noEventsShort') : ''}
        </span>
      </div>
      {list.length > 0 && (
        <ul className="voice-events">
          {list.slice(0, 8).map((e) => (
            <li key={e.key}>
              <span className="voice-event-time">{when(e)}</span>
              <span className="voice-event-title">{e.title}</span>
              <span className="voice-event-who">{names(e.memberIds).join(', ')}</span>
            </li>
          ))}
          {list.length > 8 && <li className="muted">{t('voice.moreItems', { n: list.length - 8 })}</li>}
        </ul>
      )}
    </div>
  );
}

/** at most this many entries are read aloud, the rest is counted */
const SPOKEN = 8;
const spokenList = (xs: string[]) =>
  // "und 1 weitere" would be silly: cut only if at least two are left over
  joinAnd(xs.length > SPOKEN + 1 ? [...xs.slice(0, SPOKEN), t('voice.nMore', { n: xs.length - SPOKEN })] : xs);

/** "heute", "morgen", "am Freitag, 27. November" */
function onDay(date: Date): string {
  const diff = Math.round((startOfDay(date).getTime() - startOfDay(new Date()).getTime()) / 86_400_000);
  return diff >= -1 && diff <= 2 ? dayLabel(date) : t('voice.onDay', { day: dayLabel(date) });
}

/** "Was steht auf der Einkaufsliste?" */
export function ShoppingAnswer({ speak }: { speak: (t: string) => void }) {
  const shop = useShopping();
  const items = new Map([...BUILTIN, ...shop.custom].map((i) => [i.id, i]));
  const rows = [...shop.list]
    .sort((a, b) => a.addedAt - b.addedAt)
    .flatMap((e) => {
      const item = items.get(e.itemId);
      return item ? [{ item, qty: e.qty }] : [];
    });
  // the list as it was when asked; ticking things off meanwhile must not start speaking again
  const [text] = useState(() =>
    rows.length
      ? t('voice.shoppingLine', {
          n: rows.length,
          list: spokenList(rows.map((r) => (r.qty > 1 ? `${numberWord(r.qty)} ${r.item.name}` : r.item.name))),
        })
      : t('voice.shoppingEmpty'),
  );
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🛒
        </span>
        <span>{rows.length ? t('voice.shoppingHead', { n: rows.length }) : t('voice.shoppingEmpty')}</span>
      </div>
      {rows.length > 0 && (
        <ul className="voice-events">
          {rows.slice(0, 12).map(({ item, qty }) => (
            <li key={item.id}>
              <span className="voice-event-time">{item.emoji}</span>
              <span className="voice-event-title">{item.name}</span>
              <span className="voice-event-who">{qty > 1 ? `× ${qty}` : ''}</span>
            </li>
          ))}
          {rows.length > 12 && <li className="muted">{t('voice.moreItems', { n: rows.length - 12 })}</li>}
        </ul>
      )}
    </div>
  );
}

/** "Welche Aufgaben hat Jan?" */
export function TodosAnswer({ req, speak }: { req: TodosQuestion; speak: (t: string) => void }) {
  const { members } = useStore();
  const { notes: todos } = usePinboardNotes();
  const who = whoOf(members, req.members);
  const ids = new Set(who.map((m) => m.id));
  const forWho = who.length === members.length ? t('voice.family') : joinAnd(who.map((m) => m.name));
  const open = todos
    .filter((x) => !x.done && x.memberIds.some((id) => ids.has(id)))
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.createdAt - b.createdAt);
  const names = (memberIds: string[]) =>
    memberIds.length === members.length ? t('voice.everyone') : joinAnd(members.filter((m) => memberIds.includes(m.id)).map((m) => m.name));
  const due = (d?: string) => (d ? fmt(fromYmd(d), { weekday: 'short', day: 'numeric', month: 'numeric' }) : '');

  // as it was when asked; checking one off meanwhile must not start speaking again
  const [text] = useState(() =>
    open.length
      ? t('voice.todosLine', { n: open.length, who: forWho, list: spokenList(open.map((x) => x.text)) })
      : t('voice.noTodos', { who: forWho }),
  );
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          📌
        </span>
        <span>{open.length ? t('voice.todosHead', { n: open.length, who: forWho }) : t('voice.noTodos', { who: forWho })}</span>
      </div>
      {open.length > 0 && (
        <ul className="voice-events">
          {open.slice(0, 10).map((x) => (
            <li key={x.id}>
              <span className="voice-event-time">{due(x.due)}</span>
              <span className="voice-event-title">{x.text}</span>
              <span className="voice-event-who">{who.length > 1 ? names(x.memberIds) : ''}</span>
            </li>
          ))}
          {open.length > 10 && <li className="muted">{t('voice.moreItems', { n: open.length - 10 })}</li>}
        </ul>
      )}
    </div>
  );
}

/** "Was hat Jan morgen?" – the lessons of one school day per child */
export function TimetableAnswer({ req, speak }: { req: TimetableQuestion; speak: (t: string) => void }) {
  const { members, school, paint, settings } = useStore();
  const { events: localList } = useLocalEvents();
  const who = whoOf(members, req.members);
  const date = fromYmd(req.date);
  const day = (date.getDay() + 6) % 7; // 0 = Monday
  const when = onDay(date);
  const subjects = subjectMap(school, paint);

  const rows = who.map((m) => {
    const tt = m.timetable;
    if (!tt) return { m, text: t('voice.noTimetable', { name: m.name }) };
    const freeReason = schoolFreeReason(localList, m.id, date, settings.localCalendarEnabled);
    if (freeReason) return { m, text: t('voice.schoolFreeDay', { name: m.name, when, reason: freeReason }) };
    const hours = day < 5 ? schoolHours(tt, day) : null;
    if (!hours) return { m, text: t('voice.noLessons', { name: m.name, when }) };
    const cells = (tt.cells[day] ?? []).filter((c): c is string => !!c);
    // a double lesson is read once
    const names = cells.map((id) => subjects.get(id)?.name ?? id).filter((n, i, xs) => n !== xs[i - 1]);
    return {
      m,
      text: t('voice.lessonsLine', { name: m.name, when, n: cells.length, start: hours.start, end: hours.end, list: joinAnd(names) }),
    };
  });
  // asked for the whole family: only the school children
  const shown = req.members.includes(EVERYONE) ? rows.filter((r) => r.m.timetable) : rows;
  const lines = !settings.schoolEnabled ? [t('voice.schoolOff')] : shown.length ? shown.map((r) => r.text) : [t('voice.noSchoolKids')];
  const [text] = useState(() => lines.join(' '));
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🎒
        </span>
        <span>{cap(when)}</span>
      </div>
      <ul className="voice-events">
        {lines.map((l, i) => (
          <li key={i} className="voice-text-row">
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Wer führt bei den Spielen?" – family leaderboard & top game records */
export function HighscoresAnswer({ speak }: { speak: (t: string) => void }) {
  const { members } = useStore();
  const games = useGamesSettings();
  const records = useRecords();
  const lb = useMemo(() => currentLeaderboard(records, members), [records, members]);

  const [text] = useState(() => {
    if (!games.enabled) return t('voice.gamesOff');
    if (!lb.boards.length) return t('voice.noHighscores');
    const champ = lb.champions[0];
    const lead =
      lb.champions.length === 1
        ? t('voice.highscoresLeader', { name: champ.name, n: champ.crowns })
        : t('voice.highscoresTied', { names: joinAnd(lb.champions.map((c) => c.name)), n: champ.crowns });
    const details = lb.boards.slice(0, 3).map((b) =>
      t('voice.highscoresEntry', {
        game: b.spec.shortLabel(),
        names: joinAnd(b.leaders.map((l) => l.name)),
        value: spokenRecordValue(b.spec.format, b.leader.value),
      }),
    );
    return [lb.month ? t('voice.highscoresMonth', { month: lb.month }) : '', lead, ...details].filter(Boolean).join(' ');
  });
  useSpeakOnce(text, speak);

  const head = !games.enabled
    ? t('voice.gamesOff')
    : !lb.boards.length
      ? t('voice.noHighscores')
      : t('voice.highscoresHead', {
          names: joinAnd(lb.champions.map((c) => c.name)),
          n: lb.champions[0].crowns,
        });

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🏆
        </span>
        <span>{head}</span>
      </div>
      {games.enabled && lb.boards.length > 0 && (
        <ul className="voice-events">
          {lb.boards.map((b) => (
            <li key={b.spec.key}>
              <span className="voice-event-time">{b.spec.icon}</span>
              <span className="voice-event-title">{b.spec.shortLabel()}</span>
              <span className="voice-event-who">
                {b.leaders.map((l) => l.name).join(' & ')} · {formatRecordValue(b.spec.format, b.leader.value)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Wann fährt der nächste Bus?" – live departures for the primary saved stop. */
export function DeparturesAnswer({ speak }: { speak: (t: string) => void }) {
  const { deviceMemberId } = useStore();
  const stop = scopedDepartures(usePersisted(departuresStore).stops, new Set(deviceMemberId ? [deviceMemberId] : []))[0];
  const [state, setState] = useState<'loading' | 'error' | { message: string } | LiveDeparture[]>(stop ? 'loading' : []);

  useEffect(() => {
    if (!stop) {
      speak(t('voice.noDeparturesStop'));
      return;
    }
    let alive = true;
    fetchStopDepartures(stop, true)
      .then((list) => {
        if (!alive) return;
        const now = new Date();
        const { rows, reachable } = departureBoard(list, stop, now);
        const shown = reachable.slice(0, 3);
        if (shown.length === 0) {
          const cancelled = rows.find((r) => r.dep.cancelled);
          const message = cancelled
            ? `${cancelled.dep.line} · ${t('departures.cancelled')}`
            : rows.length
              ? t('departures.missed')
              : t('voice.noDeparturesFound', { stop: stop.label || stop.name });
          setState({ message });
          speak(message);
        } else {
          setState(shown.map((row) => row.dep));
          const lines = shown.map(({ dep: d, leave }) => {
            const delayPart = d.delayMin > 0 ? t('voice.departureDelayPart', { n: d.delayMin }) : '';
            return t('voice.departureItem', {
              line: d.line,
              dir: d.direction,
              time: atTime(new Date(d.when), now),
              leave: atTime(leave, now),
              delay: delayPart,
            });
          });
          speak(t('voice.departuresSpeech', { stop: stop.label || stop.name, items: lines.join('. ') }));
        }
      })
      .catch(() => {
        if (!alive) return;
        setState('error');
        speak(t('departures.offlineHint'));
      });
    return () => {
      alive = false;
    };
  }, [stop, speak]);

  const head = !stop
    ? t('voice.noDeparturesStop')
    : state === 'loading'
      ? t('common.loading')
      : state === 'error'
        ? t('departures.offlineHint')
        : !Array.isArray(state)
          ? state.message
          : `${stop.label || stop.name} · ${t('departures.walkFromHome', { n: stop.walkMin })}`;

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🚆
        </span>
        <span>{head}</span>
      </div>
      {Array.isArray(state) && state.length > 0 && stop && (
        <ul className="voice-events">
          {state.map((d) => {
            const now = new Date();
            const { leave } = evaluateWalkStatus(d, stop.walkMin, now);
            return (
              <li key={`${d.tripId}:${d.plannedWhen}`}>
                <span className="voice-event-time">{d.line}</span>
                <span className="voice-event-title">{d.direction}</span>
                <span className="voice-event-who">
                  {t('departures.leaveAt', { time: atTime(leave, now) })} · {atTime(new Date(d.when), now)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** "Wie lange brauche ich zur Arbeit?" */
export function RouteAnswer({ query, speak }: { query: string; speak: (t: string) => void }) {
  const { deviceMemberId } = useStore();
  const storeState = usePersisted(departuresStore);
  const routes = scopedDepartures(storeState.routes, new Set(deviceMemberId ? [deviceMemberId] : []));
  const q = query.trim().toLowerCase();
  const route =
    q && q !== '*'
      ? (routes.find((r) => r.label.toLowerCase() === q) ??
        routes.find((r) => r.label.toLowerCase().includes(q) || r.to.name.toLowerCase().includes(q)))
      : routes[0];

  const [state, setState] = useState<
    | 'loading'
    | 'error'
    | { kind: 'transit'; list: LiveJourney[] }
    | { kind: 'road'; road: LiveRoadRoute }
    | { kind: 'empty'; message: string }
  >('loading');

  useEffect(() => {
    if (!route) {
      speak(q && q !== '*' ? t('voice.noRouteFound', { label: query }) : t('voice.noRouteConfigured'));
      return;
    }
    let alive = true;
    if (route.mode !== 'transit') {
      void fetchRoadRoute(route, storeState.trafficProvider ?? 'valhalla', trafficSecretsStore.get(), false)
        .then((road) => {
          if (!alive) return;
          setState({ kind: 'road', road });
          const delayPart = road.delayMin > 0 ? t('voice.roadTrafficDelayPart', { n: road.delayMin }) : '';
          speak(
            t('voice.roadRouteSpeech', {
              label: route.label,
              mode: t(`departures.modes.${route.mode}`),
              min: road.durationMin,
              delay: delayPart,
            }) +
              ' ' +
              roadEstimate(route.arriveBy, road.durationMin, new Date()) +
              (road.hasLiveTraffic ? '' : ` · ${t('departures.trafficNone')}`),
          );
        })
        .catch(() => {
          if (!alive) return;
          setState('error');
          speak(t('departures.offlineHint'));
        });
    } else {
      void fetchTransitJourneys(route, false)
        .then((list) => {
          if (!alive) return;
          const now = new Date();
          const { usable, target, rows } = journeyBoard(list, route, now);
          const shown = usable.slice(0, 2);
          const first = shown[0];
          if (!first) {
            const message =
              rows.length && rows.every((j) => j.cancelled)
                ? `${route.label} · ${t('departures.cancelled')}`
                : target
                  ? t('departures.noMatch', { time: atTime(target, now) })
                  : t('voice.noRouteFound', { label: route.label });
            setState({ kind: 'empty', message });
            speak(message);
          } else {
            setState({ kind: 'transit', list: shown });
            const delayPart = first.delayMin > 0 ? t('voice.departureDelayPart', { n: first.delayMin }) : '';
            speak(
              t('voice.routeSpeech', {
                label: route.label,
                min: first.durationMin,
                dep: atTime(new Date(first.departure), now),
                delay: delayPart,
              }),
            );
          }
        })
        .catch(() => {
          if (!alive) return;
          setState('error');
          speak(t('departures.offlineHint'));
        });
    }
    return () => {
      alive = false;
    };
  }, [route, speak, storeState.trafficProvider, q, query]);

  const head = !route
    ? q && q !== '*'
      ? t('voice.noRouteFound', { label: query })
      : t('voice.noRouteConfigured')
    : state === 'loading'
      ? t('common.loading')
      : state === 'error'
        ? t('departures.offlineHint')
        : state.kind === 'empty'
          ? state.message
          : `${route.icon} ${route.label}`;

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🧭
        </span>
        <span>{head}</span>
      </div>
      {typeof state === 'object' && state.kind === 'transit' && state.list.length > 0 && route && (
        <ul className="voice-events">
          {state.list.map((j) => (
            <li key={j.id}>
              <span className="voice-event-time">
                {fmtTime(new Date(j.departure))} → {fmtTime(new Date(j.arrival))}
              </span>
              <span className="voice-event-title">
                {j.legs
                  .filter((l) => !l.walking && l.line)
                  .map((l) => l.line)
                  .join(' › ') || route.to.name}
              </span>
              <span className="voice-event-who">
                {j.durationMin} min{j.delayMin > 0 ? ` (+${j.delayMin}')` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      {typeof state === 'object' && state.kind === 'road' && route && (
        <ul className="voice-events">
          <li>
            <span className="voice-event-time">{route.mode === 'car' ? '🚗' : '🚲'}</span>
            <span className="voice-event-title">
              {route.to.name} · {formatDistanceKm(state.road.distanceM)}
            </span>
            <span className="voice-event-who">
              {state.road.durationMin} min{state.road.delayMin > 0 ? ` (+${state.road.delayMin}')` : ''}
            </span>
          </li>
        </ul>
      )}
    </div>
  );
}

/** "Was muss heute geputzt werden?" / "Wer muss putzen?" */
export function CleaningAnswer({ req, speak }: { req: CleaningQuestion; speak: (t: string) => void }) {
  const { members, settings } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const enabled = isAnyModuleEnabled('cleaning', settings.schoolEnabled, games.enabled, miniApps);
  const { tasks } = usePersisted(cleaningStore);
  const participants = useMemo(() => cleaningMembers(members, miniApps.builtInMembers?.cleaning), [members, miniApps]);
  const memberById = useMemo(() => new Map(participants.map((m) => [m.id, m])), [participants]);
  const who = whoOf(members, req.members).filter((m) => memberById.has(m.id));
  const active = useMemo(() => {
    const today = new Date();
    return orderedCleaningTasks(tasks, today).filter(({ task }) => !req.members.length || who.some((m) => m.id === cleaningAssignee(task)));
  }, [tasks, who, req.members]);
  const dueNow = active.filter((x) => x.days <= 0);
  const shown = (dueNow.length ? dueNow : active).slice(0, 5);
  const forWho = who.length ? t('voice.forWhom', { names: joinAnd(who.map((m) => m.name)) }) : '';

  const text = useMemo(() => {
    if (!enabled) return t('voice.moduleOff', { module: t('titles.cleaning') });
    if (!active.length) return t('voice.cleaningNone', { who: forWho });
    const formatEntry = ({ task }: { task: (typeof active)[number]['task'] }) => {
      const m = memberById.get(cleaningAssignee(task) ?? '')?.name;
      return m ? `${task.title} (${m})` : task.title;
    };
    if (!dueNow.length) {
      return t('voice.cleaningNoneDueNow', { who: forWho, next: formatEntry(active[0]) });
    }
    return t('voice.cleaningDueLine', { who: forWho, list: dueNow.slice(0, 4).map(formatEntry).join(', ') });
  }, [enabled, active, dueNow, forWho, memberById]);
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🧽
        </span>
        <span>{text}</span>
      </div>
      {enabled && shown.length > 0 && (
        <ul className="voice-events">
          {shown.map(({ task, days }) => {
            const m = memberById.get(cleaningAssignee(task) ?? '');
            return (
              <li key={task.id}>
                <span className="voice-event-time">
                  {days < 0
                    ? t('cleaning.overdueDays', { n: Math.abs(days) })
                    : days === 0
                      ? t('common.today')
                      : t('dashboard.inDays', { n: days })}
                </span>
                <span className="voice-event-title">{task.title}</span>
                {m && <span className="voice-event-who">{m.name}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** "Wann muss das Auto zum TÜV?" / "Was steht bald bei den Remindern an?" */
export function RemindersAnswer({ req, speak }: { req: ReminderQuestion; speak: (t: string) => void }) {
  const { members, settings } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const enabled = isAnyModuleEnabled('reminders', settings.schoolEnabled, games.enabled, miniApps);
  const raw = usePersisted(remindersStore);
  const state = useMemo(() => scopedReminders(raw, miniApps.builtInMembers?.reminders), [raw, miniApps]);
  const who = whoOf(members, req.members).filter(
    (m) => !miniApps.builtInMembers?.reminders || miniApps.builtInMembers.reminders.includes(m.id),
  );
  const forWho = who.length ? t('voice.forWhom', { names: joinAnd(who.map((m) => m.name)) }) : '';

  const active = reminderRows(state, new Date()).filter((r) => !req.members.length || who.some((m) => !r.ownerId || r.ownerId === m.id));
  const matched = req.query ? findReminderByQuery({ ...state, items: active.map((r) => r.item) }, req.query) : null;

  const urgent = active.filter((x) => x.urgency !== 'ok');
  const shown = req.query ? active.filter((row) => row.item === matched?.item) : (urgent.length ? urgent : active).slice(0, 5);

  function answer() {
    if (!enabled) return t('voice.moduleOff', { module: t('titles.reminders') });
    if (req.query) {
      if (!matched) return t('voice.reminderNotFound', { query: req.query });
      const label = matched.entity ? `${matched.entity.name}: ${matched.item.title}` : matched.item.title;
      const dateStr = fmt(parseReminderYmd(matched.item.dueDate), { day: 'numeric', month: 'long', year: 'numeric' });
      return t('voice.reminderSingleDue', { label, date: dateStr });
    }
    if (!active.length) return t('voice.remindersNone', { who: forWho });
    const fmtEntry = (x: (typeof active)[number]) =>
      `${x.entity.name} ${x.item.title} (${fmt(parseReminderYmd(x.item.dueDate), { day: 'numeric', month: 'long' })})`;
    if (!urgent.length) {
      return t('voice.remindersAllCalm', { who: forWho, next: fmtEntry(active[0]) });
    }
    return t('voice.remindersDueLine', { who: forWho, list: urgent.slice(0, 4).map(fmtEntry).join(', ') });
  }
  const text = answer();
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🔔
        </span>
        <span>{text}</span>
      </div>
      {enabled && shown.length > 0 && (
        <ul className="voice-events">
          {shown.map(({ item, entity }) => (
            <li key={item.id}>
              <span className="voice-event-time">
                {fmt(parseReminderYmd(item.dueDate), { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
              <span className="voice-event-title">
                {entity ? `${entity.name}: ` : ''}
                {item.title}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Was steht bei den Haustieren an?" / "Wann braucht Bello seine Wurmkur?" */
export function PetsAnswer({ req, speak }: { req: PetQuestion; speak: (t: string) => void }) {
  const { settings } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const enabled = isAnyModuleEnabled('pets', settings.schoolEnabled, games.enabled, miniApps);
  const raw = usePersisted(petsStore);
  const allowed = miniApps.builtInMembers?.pets;
  const state = useMemo(() => scopedPets(raw, allowed), [raw, allowed]);

  const matched = useMemo(() => (req.query ? findPetCareTaskByQuery(state, req.query) : null), [state, req.query]);
  const active = useMemo(() => petCareRows(state, new Date()), [state]);

  const urgent = active.filter((x) => x.urgency !== 'ok');
  const shown = matched ? [matched] : req.query ? [] : (urgent.length ? urgent : active).slice(0, 5);

  const text = useMemo(() => {
    if (!enabled) return t('voice.moduleOff', { module: t('titles.pets') });
    if (req.query) {
      if (!matched) return t('voice.petNotFound', { query: req.query });
      const label = `${matched.pet.name}: ${matched.task.title}`;
      const dateStr = fmt(parsePetYmd(matched.task.dueDate), { day: 'numeric', month: 'long', year: 'numeric' });
      const last = lastOf(state.logs, (l) => l.taskId === matched.task.id);
      return [t('voice.petSingleDue', { label, date: dateStr }), last && t('pets.lastDone', { when: whenDone(last, new Date()) })]
        .filter(Boolean)
        .join(' ');
    }
    if (!active.length) return t('voice.petsNone');
    const fmtEntry = (x: (typeof active)[number]) =>
      `${x.pet.name} ${x.task.title} (${fmt(parsePetYmd(x.task.dueDate), { day: 'numeric', month: 'long' })})`;
    if (!urgent.length) return t('voice.petsAllCalm', { next: fmtEntry(active[0]) });
    return t('voice.petsDueLine', { list: urgent.slice(0, 4).map(fmtEntry).join(', ') });
  }, [enabled, req.query, matched, active, urgent, state.logs]);
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🐾
        </span>
        <span>{text}</span>
      </div>
      {enabled && shown.length > 0 && (
        <ul className="voice-events">
          {shown.map(({ task, pet }) => (
            <li key={task.id}>
              <span className="voice-event-time">
                {fmt(parsePetYmd(task.dueDate), { day: 'numeric', month: 'short', year: 'numeric' })}
              </span>
              <span className="voice-event-title">
                {pet.name}: {task.title}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** "Welche Arzttermine stehen an?" / "Welche Impfungen laufen bald ab?" */
export function HealthAnswer({ req, speak, profile }: { req: HealthQuestion; speak: (t: string) => void; profile?: string | null }) {
  const { members, settings } = useStore();
  const games = useGamesSettings();
  const miniApps = useMiniApps();
  const enabled = isAnyModuleEnabled('health', settings.schoolEnabled, games.enabled, miniApps);
  const state = usePersisted(healthStore);
  const { enabledFeatures } = usePersisted(healthSettingsStore);
  const [initialProfile] = useState(profile);
  const member = profile === initialProfile ? healthVoiceMember(members, profile, req.members, miniApps.builtInMembers?.health) : undefined;
  const forWho = member ? t('voice.forWhom', { names: member.name }) : '';
  const entries = useMemo(() => {
    const today = new Date();
    const out: { id: string; title: string; date: string; days: number; urgent: boolean; memberName?: string }[] = [];
    if (!enabled || !member) return out;
    const booked = enabledFeatures.appointments ? bookedCareIds(state) : new Set<string>();
    for (const a of enabledFeatures.appointments ? state.appointments : []) {
      if (a.done || a.memberId !== member.id) continue;
      const days = healthDaysUntil(a.date, today);
      out.push({
        id: `a:${a.id}`,
        title: a.title,
        date: a.date,
        days,
        urgent: days <= 14,
        memberName: member.name,
      });
    }
    for (const c of enabledFeatures.appointments ? state.checkups : []) {
      if (c.memberId !== member.id || booked.has(c.id)) continue;
      const days = healthDaysUntil(c.dueDate, today);
      out.push({
        id: `c:${c.id}`,
        title: c.title,
        date: c.dueDate,
        days,
        urgent: days <= 30,
        memberName: member.name,
      });
    }
    for (const v of enabledFeatures.vaccines ? state.vaccines : []) {
      if (v.memberId !== member.id || booked.has(v.id)) continue;
      const st = vaccineStatus(v, today);
      if (st.status === 'expired' || st.status === 'soon') {
        out.push({
          id: `v:${v.id}`,
          title: t('voice.healthVaccineDue', { name: v.name }),
          date: v.validUntil!,
          days: st.daysLeft ?? 0,
          urgent: true,
          memberName: member.name,
        });
      }
    }
    return out.sort((a, b) => a.days - b.days);
  }, [state, member, enabled, enabledFeatures]);

  const urgent = entries.filter((e) => e.urgent);
  const shown = (urgent.length ? urgent : entries).slice(0, 5);

  const text = useMemo(() => {
    if (!enabled) return t('voice.moduleOff', { module: t('titles.health') });
    if (!member) return t('health.voiceChoose');
    if (!enabledFeatures.appointments && !enabledFeatures.vaccines) return t('health.sectionsOff');
    if (!entries.length) return t('voice.healthNone', { who: forWho });
    const fmtEntry = (e: (typeof entries)[number]) => {
      const dateStr = fmt(parseHealthYmd(e.date), { day: 'numeric', month: 'long' });
      return `${e.title} (${dateStr})`;
    };
    if (!urgent.length) return t('voice.healthAllCalm', { who: forWho, next: fmtEntry(entries[0]) });
    return t('voice.healthDueLine', { who: forWho, list: urgent.slice(0, 4).map(fmtEntry).join(', ') });
  }, [enabled, entries, urgent, forWho, member, enabledFeatures]);
  useSpeakOnce(text, speak);

  return (
    <div className="voice-answer events">
      <div className="voice-answer-head">
        <span className="voice-line-icon" aria-hidden>
          🩺
        </span>
        <span>{text}</span>
      </div>
      {enabled && shown.length > 0 && (
        <ul className="voice-events">
          {shown.map((e) => (
            <li key={e.id}>
              <span className="voice-event-time">{fmt(parseHealthYmd(e.date), { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <span className="voice-event-title">{e.title}</span>
              {e.memberName && <span className="voice-event-who">{e.memberName}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
