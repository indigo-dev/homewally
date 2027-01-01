import type { ReactNode } from 'react';
import type { PrepPic } from '../lib/prepScenarios';

/* Real things in their own colours (role A) on a neutral tile, large enough to be read from across the room. */
const INK = '#33405a';
const METAL = '#cfd8e6';
const WATER = '#4aa8e8';
const WOOD = '#c98d55';
const SKIN = '#f2c29b';
const RED = '#e5484d';
const YELLOW = '#f7c948';
const GREEN = '#3fa66b';
const line = { stroke: INK, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const bare = { ...line, fill: 'none' } as const;

const Person = ({ x, y, s = 1, color }: { x: number; y: number; s?: number; color: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-13 40V22a13 13 0 0 1 26 0v18z" fill={color} {...line} />
    <circle cy="0" r="10" fill={SKIN} {...line} />
  </g>
);

const PICTURES: Record<PrepPic, ReactNode> = {
  fuse: (
    <>
      <rect x="18" y="16" width="84" height="88" rx="8" fill={METAL} {...line} />
      <rect x="28" y="30" width="64" height="36" rx="4" fill="#fff" {...line} />
      {[36, 50, 64, 78].map((x, i) => (
        <rect key={x} x={x - 1} y={i === 2 ? 50 : 36} width="8" height="12" rx="2" fill={i === 2 ? RED : INK} />
      ))}
      <path d="M64 72 52 88h10l-4 12 14-17H62z" fill={YELLOW} {...line} strokeWidth={2.5} />
    </>
  ),
  tub: (
    <>
      <path d="M22 62V30a10 10 0 0 1 20 0v3" {...bare} />
      <path d="M35 34h14l-2 7H37z" fill={METAL} {...line} />
      <path d="M42 44v18" stroke={WATER} strokeWidth="6" strokeLinecap="round" />
      <path d="M12 62h96v10a24 24 0 0 1-24 24H36a24 24 0 0 1-24-24z" fill="#fff" {...line} />
      <path d="M16 68q11-7 22 0t22 0 22 0 22 0v6a20 20 0 0 1-20 19H36a20 20 0 0 1-20-19z" fill={WATER} />
      <path d="M30 97v8M90 97v8" {...bare} />
    </>
  ),
  fridge: (
    <>
      <rect x="32" y="10" width="56" height="98" rx="8" fill={METAL} {...line} />
      <path d="M32 44h56M42 24v10M42 54v20" {...bare} />
      <path d="M70 62v28M58 69l24 14M82 69 58 83" stroke={WATER} strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  plug: (
    <>
      <rect x="62" y="20" width="44" height="44" rx="8" fill="#fff" {...line} />
      <circle cx="84" cy="42" r="14" fill={METAL} {...line} />
      <circle cx="79" cy="42" r="2.5" fill={INK} />
      <circle cx="89" cy="42" r="2.5" fill={INK} />
      <path d="M22 108c0-16 20-10 20-24" {...bare} />
      <path d="M28 62h28v10a14 14 0 0 1-28 0z" fill={RED} {...line} />
      <path d="M36 62V50M48 62V50" {...bare} />
    </>
  ),
  radio: (
    <>
      <path d="M34 44 84 14" {...bare} />
      <rect x="14" y="44" width="92" height="56" rx="9" fill={RED} {...line} />
      <circle cx="42" cy="72" r="18" fill="#fff" {...line} />
      <circle cx="42" cy="72" r="6" fill={INK} />
      <rect x="68" y="56" width="28" height="12" rx="3" fill="#fff" {...line} strokeWidth={2.5} />
      <circle cx="75" cy="84" r="5" fill={INK} />
      <circle cx="90" cy="84" r="5" fill={INK} />
    </>
  ),
  phone: (
    <>
      <rect x="36" y="10" width="48" height="100" rx="10" fill={INK} {...line} />
      <rect x="41" y="20" width="38" height="78" rx="3" fill="#fff" />
      <rect x="49" y="42" width="22" height="38" rx="4" fill="#fff" {...line} />
      <path d="M55 38h10" {...bare} strokeWidth={5} />
      <rect x="53" y="66" width="14" height="10" rx="2" fill={GREEN} />
    </>
  ),
  upstairs: (
    <>
      <path d="M8 92q13-9 26 0t26 0 26 0 26 0v18H8z" fill={WATER} />
      <path d="M14 104h20V86h20V68h20V50h20V32h14v72z" fill={WOOD} {...line} />
      <path d="M30 60 54 36M54 36H38M54 36v16" stroke={GREEN} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  folder: (
    <>
      <path d="M12 34h32l9 11h55v57H12z" fill={YELLOW} {...line} />
      <rect x="34" y="22" width="46" height="46" rx="3" fill="#fff" {...line} />
      <path d="M43 34h28M43 44h20" {...bare} />
      <path d="M12 56h96v46H12z" fill={YELLOW} {...line} />
      <path d="M60 68v22M49 79h22" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  drain: (
    <>
      <path d="M10 48h100" {...bare} />
      <ellipse cx="60" cy="72" rx="44" ry="24" fill={METAL} {...line} />
      <path d="M36 62v20M48 57v30M60 55v34M72 57v30M84 62v20" {...bare} strokeWidth={5} />
      <path d="M60 10c-7 10-10 14-10 19a10 10 0 0 0 20 0c0-5-3-9-10-19z" fill={WATER} {...line} />
    </>
  ),
  room: (
    <>
      <path d="M12 52 60 14l48 38v54H12z" fill="#ffe3b0" {...line} />
      <Person x={34} y={62} color={WATER} />
      <Person x={86} y={62} color={GREEN} />
      <Person x={60} y={74} s={0.76} color={RED} />
    </>
  ),
  door: (
    <>
      <path d="M24 106V14h72v92" fill="#fff" {...line} />
      <rect x="32" y="22" width="56" height="84" fill={WOOD} {...line} />
      <path d="M42 34h36v22H42zM42 66h36v28H42z" {...bare} strokeWidth={2.5} />
      <circle cx="81" cy="62" r="3.5" fill={YELLOW} {...line} strokeWidth={2} />
      <path d="M14 106h92" {...bare} strokeWidth={5} />
    </>
  ),
  shutter: (
    <>
      <rect x="16" y="14" width="88" height="88" rx="4" fill="#a9d8f5" {...line} />
      <path d="M60 14v88" {...bare} />
      <path d="M16 14h88v54H16z" fill={METAL} {...line} />
      <path d="M16 27h88M16 41h88M16 54h88" {...bare} strokeWidth={2.5} />
      <path d="M60 74v18M52 85l8 8 8-8" stroke={GREEN} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  warm: (
    <>
      <path d="M26 108V92a34 34 0 0 1 68 0v16z" fill={RED} {...line} />
      <circle cx="60" cy="52" r="23" fill={SKIN} {...line} />
      <path d="M36 46a24 26 0 0 1 48 0z" fill={WATER} {...line} />
      <rect x="32" y="40" width="56" height="11" rx="5" fill="#fff" {...line} />
      <circle cx="60" cy="15" r="7" fill="#fff" {...line} />
      <path d="M38 76q22 13 44 0v10q-22 13-44 0z" fill={YELLOW} {...line} />
      <circle cx="52" cy="58" r="2.4" fill={INK} />
      <circle cx="68" cy="58" r="2.4" fill={INK} />
    </>
  ),
  tap: (
    <>
      <path d="M12 50h58a20 20 0 0 1 20 20v12H72V72a4 4 0 0 0-4-4H12z" fill={METAL} {...line} />
      <path d="M44 50V34" {...bare} strokeWidth={7} />
      <path d="M24 28h40" stroke={RED} strokeWidth="11" strokeLinecap="round" />
      <path d="M72 96 90 112M90 96 72 112" stroke={RED} strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  bottles: (
    <>
      {[36, 84].map((x) => (
        <g key={x}>
          <rect x={x - 7} y="12" width="14" height="10" rx="2" fill={RED} {...line} />
          <path d={`M${x - 6} 22h12v8q11 5 11 17v55q0 6-6 6h-22q-6 0-6-6V47q0-12 11-17z`} fill="#d8effc" {...line} />
          <path d={`M${x - 15} 56h30v44q0 5-4 5h-22q-4 0-4-5z`} fill={WATER} />
          <path d={`M${x - 17} 62h34v18h-34z`} fill="#fff" {...line} strokeWidth={2.5} />
        </g>
      ))}
    </>
  ),
  pot: (
    <>
      <path d="M42 30q-7-8 0-16M60 30q-7-8 0-16M78 30q-7-8 0-16" stroke="#9fb3cc" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M8 58h16M96 58h16" {...bare} strokeWidth={7} />
      <path d="M22 44h76v34a14 14 0 0 1-14 14H36a14 14 0 0 1-14-14z" fill={METAL} {...line} />
      <ellipse cx="60" cy="44" rx="38" ry="9" fill={WATER} {...line} />
      <circle cx="48" cy="43" r="3.5" fill="#fff" />
      <circle cx="64" cy="46" r="3" fill="#fff" />
      <circle cx="76" cy="42" r="3.5" fill="#fff" />
      <path d="M40 110q-6-8 2-14 6 6 2 14zM62 110q-6-8 2-14 6 6 2 14zM84 110q-6-8 2-14 6 6 2 14z" fill="#ff8a3d" />
    </>
  ),
  wipes: (
    <>
      <rect x="16" y="52" width="88" height="48" rx="12" fill={WATER} {...line} />
      <ellipse cx="60" cy="62" rx="27" ry="8" fill="#fff" {...line} />
      <path d="M44 62c-4-16 6-20 2-36 12 7 12-9 26-6-5 15 10 22 4 42z" fill="#fff" {...line} />
      <path d="M52 86h16M60 78v16" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  exit: (
    <>
      <rect x="8" y="12" width="104" height="96" rx="10" fill={GREEN} {...line} />
      <path d="M76 24h24v72H76" stroke="#fff" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="50" cy="33" r="8" fill="#fff" />
      <path
        d="M46 46 38 68l16 8-4 18M38 68 22 82M46 48l16 10 10-4M44 48 28 56"
        stroke="#fff"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  ),
  call: (
    <>
      <circle cx="60" cy="60" r="50" fill={RED} {...line} />
      <path d="M38 32q6-5 11 2l6 9q3 5-2 9l-4 3q6 11 17 17l3-4q4-5 9-2l9 6q7 5 2 11-9 11-25 3-24-12-33-35-5-12 7-19z" fill="#fff" />
    </>
  ),
  flag: (
    <>
      <path d="M12 106q48-20 96 0z" fill={GREEN} {...line} />
      <path d="M42 98V14" {...bare} strokeWidth={5} />
      <path d="M44 16h46l-12 15 12 15H44z" fill={RED} {...line} />
      <Person x={76} y={66} s={0.72} color={WATER} />
      <Person x={22} y={68} s={0.66} color={YELLOW} />
    </>
  ),
  chair: (
    <>
      <path d="M30 14h34l-5 42H35z" fill={WOOD} {...line} />
      <path d="M24 56h46v9H24z" fill={WOOD} {...line} />
      <path d="M30 65 24 104M64 65l6 39" {...bare} strokeWidth={5} />
      <path d="M80 78h28l-5 26H85z" fill="#d9734a" {...line} />
      <path d="M94 78V56M94 66q-14-2-13-14 13 0 13 14zM94 60q12-2 12-13-12 0-12 13z" fill={GREEN} {...line} />
    </>
  ),
  window: (
    <>
      <rect x="18" y="12" width="84" height="84" rx="5" fill="#fff" {...line} />
      <path d="M27 21h29v66H27zM64 21h29v66H64z" fill="#a9d8f5" {...line} />
      <path d="M60 50v16" {...bare} strokeWidth={6} />
      <path d="M10 102h100" {...bare} strokeWidth={6} />
      <path d="M34 36h14M34 48h10M71 36h14M71 48h10" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  inside: (
    <>
      <path d="M10 54 60 14l50 40v52H10z" fill="#ffe3b0" {...line} />
      <rect x="76" y="58" width="24" height="26" fill="#a9d8f5" {...line} />
      <Person x={32} y={66} color={RED} />
      <path d="M68 72H52M58 65l-7 7 7 7" stroke={GREEN} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  battery: (
    <>
      <rect x="14" y="26" width="40" height="76" rx="8" fill={INK} {...line} />
      <rect x="20" y="35" width="28" height="56" rx="2" fill="#fff" />
      <rect x="24" y="52" width="20" height="35" rx="2" fill={GREEN} />
      <path d="M54 64h14" {...bare} strokeWidth={5} />
      <rect x="68" y="38" width="38" height="54" rx="7" fill={GREEN} {...line} />
      <path d="M90 46 78 66h9l-4 17 14-22h-9z" fill={YELLOW} {...line} strokeWidth={2} />
    </>
  ),
};

export const StepPicture = ({ pic, className }: { pic: PrepPic; className?: string }) => (
  <svg className={className} viewBox="0 0 120 120" aria-hidden>
    {PICTURES[pic]}
  </svg>
);
