import { Avatar } from '../../src/components/Avatar';
import { Icon, type IconName } from '../../src/components/Icon';
import type { Member } from '../../src/types';
import type { Person } from './model';

// Local demo portraits. The actual component still owns size, colour, name and stacking.
function portrait(
  name: Person,
  color: string,
  hair: string,
  skin: string,
  shirt: string,
  back: string,
  fringe: string,
  glasses = '',
): Member {
  const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <circle cx="32" cy="32" r="32" fill="${color}"/>
  <path fill="${hair}" d="${back}"/>
  <path fill="${shirt}" d="M7 67q3-18 25-18t25 18"/>
  <g fill="${skin}">
  <rect x="26" y="40" width="12" height="15" rx="6"/>
  <ellipse cx="32" cy="31" rx="16" ry="18"/>
  <circle cx="16" cy="32" r="3.3"/><circle cx="48" cy="32" r="3.3"/></g>
  <path fill="${hair}" d="${fringe}"/>
  <g fill="#302236"><ellipse cx="25" cy="31" rx="1.7" ry="2.2"/><ellipse cx="39" cy="31" rx="1.7" ry="2.2"/></g>
  <path d="M28 39q4 4 8 0" fill="none" stroke="#9e483b" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M21 26q3-2 6-1m10 0q3-1 6 1" fill="none" stroke="${hair}" stroke-width="1.5" stroke-linecap="round"/>${glasses}</svg>`;
  return { id: name, name, color, avatar: { type: 'image', dataUrl: 'data:image/svg+xml,' + encodeURIComponent(drawing) } };
}

export const people = {
  Mia: portrait('Mia', '#fbd5c8', '#6a3728', '#ffd1ac', '#c04758', 'M10 55Q5 7 32 7t21 49', 'M14 32Q8 9 32 9t17 23Q44 21 34 17q-7 9-20 15'),
  Ben: portrait(
    'Ben',
    '#b6ddfa',
    '#382d32',
    '#de9961',
    '#366cb8',
    'M13 29Q6 16 15 13Q21 0 33 8Q55 6 50 30',
    'M15 31q2-4 3-13 12 6 24 0l6 12 1-13Q35 1 14 17Z',
    '<path fill="none" stroke="#322a36" stroke-width="1.8" d="M19 30a6 6 0 1 0 12 0a6 6 0 1 0-12 0m14 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0M31 30h2"/>',
  ),
  Lina: portrait(
    'Lina',
    '#ead5fc',
    '#603134',
    '#cc8658',
    '#8556c3',
    'M10 26Q8 9 32 9t22 20L50 49H14Z M8 18a10 10 0 1 1 19 0 M38 15a9 9 0 1 1 17 2',
    'M12 30Q9 11 32 11t19 20l-7-10q-11 5-23-1z',
  ),
  Finn: portrait(
    'Finn',
    '#b5e7db',
    '#bc6027',
    '#ffcf9c',
    '#198676',
    'M14 29Q8 19 16 14Q20 5 31 9Q47 5 50 25L47 34',
    'M14 30Q9 12 28 11t22 19l-9-10q-5 5-12 4l4-6q-8 8-14 5Z',
  ),
};
export function Face({ who, size = 34, label = false }: { who: Person; size?: number; label?: boolean }) {
  return (
    <span className="person">
      <Avatar member={people[who]} size={size} ring={false} />
      {label && <span>{who}</span>}
    </span>
  );
}
// The standalone export embeds the same PNGs that Vite serves from public/.
declare const EMBEDDED_ART: Record<string, string> | undefined;
export function Picture({ code, icon }: { code?: string; icon: IconName }) {
  if (!code)
    return (
      <span className="emblem">
        <Icon name={icon} />
      </span>
    );
  const url =
    typeof EMBEDDED_ART === 'undefined'
      ? (code.startsWith('1') ? '/symbols/fluent-3d/' : '/weather-icons/fluent-3d/') + code + '.png'
      : EMBEDDED_ART[code];
  return <img className="picture" alt="" src={url} />;
}

export function ModeIcon({ dark }: { dark: boolean }) {
  return (
    <svg className="ui-icon" viewBox="0 0 24 24" aria-hidden>
      {dark ? (
        <path d="M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
      ) : (
        <path d="M20.9 14.2A9.2 9.2 0 0 1 9.8 3.1a9.2 9.2 0 1 0 11.1 11.1Z" />
      )}
    </svg>
  );
}

// One landscape across the system. Keep the upper left clear for text.
export function Landscape() {
  return (
    <svg className="landscape" viewBox="0 0 460 230" aria-hidden preserveAspectRatio="xMaxYMax meet">
      <defs>
        <linearGradient id="sunset" x2="0.3" y2="1">
          <stop stopColor="#ffde88" />
          <stop offset="1" stopColor="#ffa093" />
        </linearGradient>
        <g id="tree">
          <path d="M0 0v-24" stroke="currentColor" strokeWidth="2" />
          <path d="M0-57l-9 24h4l-10 23H15L5-33h4Z" fill="currentColor" />
        </g>
        <g id="bush">
          <path d="M0 0a10 10 0 0 1 11-11 11 11 0 0 1 20-6 10 10 0 0 1 10 17Z" fill="currentColor" />
        </g>
      </defs>
      <circle cx="362" cy="91" r="59" fill="url(#sunset)" />
      <g fill="var(--cloud)">
        <path d="M385 52q0-12 13-11c7-21 34-17 36 2q11-1 14 9z" />
        <path d="M260 99q0-9 10-9c2-12 23-19 30 1q14-3 15 8z" />
      </g>
      <path d="M277 60q5 0 8 5 3-7 8-8m-38-14q8 0 11 6 5-9 11-9" stroke="var(--hill3)" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path fill="var(--hill1)" d="M0 199Q75 158 166 171C245 176 266 117 320 120S413 69 460 88V230H0Z" />
      <path fill="var(--hill2)" d="M0 177C65 136 166 201 239 168S394 103 460 116V230H0Z" />
      <g color="var(--hill3)">
        <use href="#tree" transform="translate(288 181) scale(.83)" />
        <use href="#tree" transform="translate(262 179) scale(.56)" />
        <use href="#tree" transform="translate(430 166) scale(1.34)" />
        <use href="#tree" transform="translate(454 173) scale(1.1)" />
      </g>
      <g transform="translate(314 98)">
        <path d="M60 26V9h10v20" fill="#553556" />
        <path d="M0 40 27 9l28 30v44H0Z" fill="#fff3cd" />
        <path d="M55 39h35v44H55z" fill="#f3b190" />
        <path d="M-6 41 23 7h42l32 34H53L26 13 3 41Z" fill="#fa7464" />
        <path d="m27 7 32 34h38L65 7Z" fill="#d9524e" />
        <path d="M19 83V60a8 8 0 0 1 16 0v23M22 30h10v11H22zM65 52h12v14H65z" fill="#58457d" />
      </g>
      <g color="var(--hill3)">
        <use href="#bush" x="290" y="182" />
        <use href="#bush" x="375" y="172" />
      </g>
      <path d="M0 200C89 157 160 219 252 186S407 193 460 145V230H0Z" fill="var(--hill3)" />
      <path d="M332 173C267 188 388 184 332 207Q299 221 289 230H219Q234 215 306 203C379 191 251 192 329 173Z" fill="#ffe5bb" />
      <path fill="var(--hill4)" d="M0 189Q53 165 205 230H0ZM460 173Q391 171 329 230H460Z" />
      <g color="var(--hill4)">
        <use href="#tree" transform="translate(69 219) scale(1.04)" />
        <use href="#tree" transform="translate(91 210) scale(.7)" />
        <use href="#bush" x="401" y="198" />
      </g>
      <path d="M189 212l3-4m-9 0-2-3m32-8 2-4m216 20 3-5m-8 2-2-4" stroke="#ffce82" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

// Illustrative subjects in the concept gallery, each drawn on a 48-unit grid.
const subjects = {
  games: [
    <>
      <ellipse cx="22" cy="37" rx="17" ry="5" />
      <path d="M22 37V5l17 7-17 7" />
      <circle cx="10" cy="28" r="3" />
    </>,
    <>
      <rect x="7" y="9" width="21" height="28" rx="4" transform="rotate(-12 17 23)" />
      <rect x="19" y="12" width="21" height="28" rx="4" fill="var(--tint-base)" />
      <path d="m29 19 5 7-5 7-5-7z" />
    </>,
    <>
      <circle cx="16" cy="14" r="6" />
      <circle cx="34" cy="20" r="5" />
      <circle cx="23" cy="29" r="3" />
      <path d="M5 33l12 8m26-8-12 8M33 6l-3 3m11 1-3 3" />
    </>,
    <path d="M5 18 14 7h20l9 11-19 23zM5 18h38M14 7l10 34L34 7M17 18l7-11 7 11" />,
    <>
      <circle cx="24" cy="24" r="18" />
      <circle cx="24" cy="19" r="4.5" />
      <circle cx="24" cy="29" r="5.5" />
    </>,
    <>
      <circle cx="24" cy="24" r="12" />
      <path d="M24 6v6m0 24v6M6 24h6m24 0h6M11 11l5 5m16 16 5 5M11 37l5-5m16-16 5-5M19 23q0-4 4-4" />
    </>,
  ],
  apps: [
    <>
      <path d="M5 14h10l4-6h10l4 6h10v25H5z" />
      <circle cx="24" cy="26" r="8" />
    </>,
    <path d="m5 11 13-5 12 5 13-5v31l-13 5-12-5-13 5zM18 6v31m12-26v31" />,
    <>
      <circle cx="24" cy="24" r="18" />
      <path d="M24 11v13l9 6" />
    </>,
    <>
      <path d="M15 34V12l22-6v23M15 18l22-6" />
      <circle cx="10" cy="35" r="5" />
      <circle cx="32" cy="30" r="5" />
    </>,
    <>
      <rect x="5" y="7" width="38" height="34" rx="5" />
      <circle cx="16" cy="18" r="4" />
      <path d="m6 37 10-10 5 5 10-12 12 13" />
    </>,
    <>
      <rect x="8" y="5" width="32" height="38" rx="5" />
      <path d="M15 13h18v6H15zM16 27h1m6 0h1m7 0h1m-16 8h1m6 0h1m7-1h1" />
    </>,
  ],
};

export function TileArt({ kind, index }: { kind: 'games' | 'apps'; index: number }) {
  return (
    <span className="emblem">
      <svg className="ui-icon" viewBox="0 0 48 48" stroke="currentColor" aria-hidden>
        <g strokeWidth="3.1">{subjects[kind][index]}</g>
      </svg>
    </span>
  );
}
