import { useState } from 'react';
import { t } from '../i18n';
import { placeOfSlot } from '../lib/prepAreas';
import type { PreppingState } from '../lib/prepping';
import type { PrepSpotId, PrepStepPlace, PrepStepSlot } from '../lib/preppingCatalog';
import { roomOfPlace, roomOfSpot, type PrepRoom } from '../lib/prepRooms';
import { THINGS } from './PrepHouse';
import { placeText } from './wording';

const SPOTS: readonly PrepSpotId[] = [
  'fuseBox',
  'waterShutoff',
  'gasShutoff',
  'fireExtinguisher',
  'firstAidLocation',
  'documentsLocation',
  'meetingPointNear',
  'meetingPointFar',
  'radioStation',
];

/** Things in a 26 × 24 box, like those in the stock house. */
const SIGNS: Record<PrepSpotId | PrepStepSlot, { body: string; mark?: string }> = {
  fuseBox: { body: 'M4 2h18v20H4z', mark: 'M14 5l-5 7h7l-4 7' },
  waterShutoff: { body: 'M2 10h8V6H5V2h12v4h-5v4h5a6 6 0 0 1 6 6v5h-6v-4H2z' },
  gasShutoff: { body: 'M13 2c6 6 8 9 8 13a8 8 0 0 1-16 0c0-4 4-6 8-13z', mark: 'M13 13c2 2 3 3 3 5' },
  fireExtinguisher: { body: 'M8 8h10v14H8zM10 3h6v5h-6zM16 3h6v2h-6z', mark: 'M8 14h10' },
  firstAidLocation: THINGS['chk-firstaid-kit'],
  documentsLocation: THINGS['chk-docs-folder'],
  meetingPointNear: { body: 'M6 2h16l-4 5 4 5H8v10H6z' },
  meetingPointFar: { body: 'M6 2h16l-4 5 4 5H8v10H6z' },
  radioStation: THINGS['chk-radio-crank'],
  'chk-radio-crank': THINGS['chk-radio-crank'],
  'chk-grab-bag': THINGS['chk-grab-bag'],
  'chk-cooking-warmth': THINGS['chk-cooking-warmth'],
  'chk-power-bank': THINGS['chk-power-bank'],
  'chk-hygiene-kit': THINGS['chk-hygiene-kit'],
  'chk-water-store': { body: 'M9 7h8l3 5v10H6V12zM10 2h6v5h-6z', mark: 'M6 15h14' },
};

export interface HomePlace {
  id: PrepSpotId | PrepStepSlot;
  name: string;
  text: string;
  room?: PrepRoom;
}
export function homePlace(state: PreppingState, place: PrepStepPlace): HomePlace {
  if ('spot' in place) {
    const text = state.plan[place.spot];
    return { id: place.spot, name: t(`prepping.spots.${place.spot}`), text, room: roomOfSpot(place.spot, text) };
  }
  const where = placeOfSlot(state, place.slot);
  return { id: place.slot, name: t(`prepping.drill.things.${place.slot}`), text: placeText(where), room: roomOfPlace(where) };
}

const Sign = ({ id }: { id: HomePlace['id'] }) => (
  <>
    <path className="prep-thing-body" d={SIGNS[id].body} />
    {SIGNS[id].mark && <path className="prep-thing-mark" d={SIGNS[id].mark} />}
  </>
);
export const SpotSign = ({ id }: { id: HomePlace['id'] }) => (
  <svg className="prep-sign" viewBox="-1 -1 28 26" width="30" height="28" aria-hidden>
    <Sign id={id} />
  </svg>
);

const ROOMS: Record<Exclude<PrepRoom, 'near' | 'far'>, readonly [x: number, y: number, w: number, h: number]> = {
  attic: [92, 52, 116, 48],
  bath: [32, 104, 76, 62],
  study: [112, 104, 76, 62],
  bedroom: [192, 104, 76, 62],
  kitchen: [32, 170, 76, 62],
  hall: [112, 170, 76, 62],
  living: [192, 170, 76, 62],
  cellar: [32, 242, 236, 58],
  garage: [276, 178, 62, 56],
};
/** Top left corner of the signs in a room, and how many stand side by side. */
const SPACE: Record<PrepRoom, readonly [x: number, y: number, perRow: number]> = {
  attic: [100, 73, 4],
  bath: [39, 126, 2],
  study: [119, 126, 2],
  bedroom: [199, 126, 2],
  kitchen: [39, 192, 2],
  hall: [119, 192, 2],
  living: [199, 192, 2],
  cellar: [42, 268, 7],
  garage: [279, 200, 2],
  near: [352, 212, 1],
  far: [380, 96, 1],
};

/**
 * The important places as signs in a house. The household writes them down in its own words, and a sign stands in a room
 * only if those words name one. Everything else waits below the house instead of pretending to know.
 */
export function SpotsHouse({
  state,
  needed,
  onEdit,
}: {
  state: PreppingState;
  /** what the step on screen needs lights up */
  needed: readonly HomePlace[];
  onEdit: () => void;
}) {
  const [picked, setPicked] = useState<HomePlace['id']>();
  const spots = SPOTS.map((spot) => homePlace(state, { spot }));
  const places = [...spots, ...needed.filter((n) => n.text && !spots.some((s) => s.id === n.id))];
  const chosen = places.find((p) => p.id === picked);
  const lit = new Set(chosen ? [chosen.id] : needed.map((n) => n.id));
  const rooms = new Set(places.filter((p) => lit.has(p.id)).map((p) => p.room));
  const shown = chosen ? [chosen] : needed;
  return (
    <section className="prep-card prep-spots">
      <div className="prep-guide-head">
        <h2>{t('prepping.houseSectionTitle')}</h2>
        <button type="button" className="btn small" onClick={onEdit}>
          {t('common.edit')}
        </button>
      </div>
      <svg className="prep-house prep-spots-house" viewBox="0 0 420 306" aria-hidden>
        <path className="prep-ground" d="M2 237H418" />
        <path className="prep-hill" d="M344 237q32-116 74-112v112z" />
        <path className="prep-roof" d="M150 6 12 101H288Z" />
        <path className="prep-roof" d="M272 178l35-18 35 18z" />
        {Object.entries(ROOMS).map(([id, [x, y, w, h]]) => {
          const room = id as keyof typeof ROOMS;
          return (
            <g key={id} className={`prep-room ${rooms.has(room) ? 'lit' : ''}`}>
              <rect className="prep-wall" x={x} y={y} width={w} height={h} rx={8} />
              <text x={room === 'attic' ? 150 : x + 7} y={y + 16} textAnchor={room === 'attic' ? 'middle' : undefined}>
                {t(`prepping.rooms.${room}`)}
              </text>
            </g>
          );
        })}
        {places.map((place, i) => {
          if (!place.room) return null;
          const [x, y, perRow] = SPACE[place.room];
          const nth = places.slice(0, i).filter((p) => p.room === place.room).length;
          const tight = places.filter((p) => p.room === place.room).length > perRow;
          // more signs than fit next to each other move closer together
          const step = tight ? (perRow * 32) / places.filter((p) => p.room === place.room).length : 33;
          return (
            <g
              key={place.id}
              className={`prep-spot ${lit.has(place.id) ? 'on' : ''}`}
              transform={`translate(${x + nth * step} ${y})`}
              onClick={() => setPicked((cur) => (cur === place.id ? undefined : place.id))}
            >
              <rect x="-4" y="-8" width="34" height="40" fill="transparent" />
              <Sign id={place.id} />
            </g>
          );
        })}
      </svg>
      <div className="prep-spot-say" aria-live="polite">
        {shown.length ? (
          shown.map((p) => (
            <p key={p.id}>
              {p.name}: <strong className={p.text ? '' : 'unknown'}>{p.text || t('prepping.notSetYet')}</strong>
            </p>
          ))
        ) : (
          <p className="muted">{t('prepping.spotHint')}</p>
        )}
      </div>
      <div className="prep-spot-chips" role="group" aria-label={t('prepping.houseSectionTitle')}>
        {spots.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`${lit.has(p.id) ? 'on' : ''} ${p.text ? '' : 'unknown'}`}
            aria-pressed={picked === p.id}
            onClick={() => setPicked((cur) => (cur === p.id ? undefined : p.id))}
          >
            <SpotSign id={p.id} />
            <span>{p.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
