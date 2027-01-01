import { petMates, type PetCoat, type PetProfile, type PetSpecies } from '../lib/pets';
import './petArt.css';

/** Coats that suit a species; the first one is drawn until someone picks another. */
export const COATS: Record<PetSpecies, readonly PetCoat[]> = {
  dog: ['sand', 'brown', 'black', 'grey', 'white', 'ginger'],
  cat: ['grey', 'ginger', 'black', 'white', 'brown', 'sand'],
  bird: ['green', 'blue', 'yellow', 'white', 'grey'],
  small: ['brown', 'sand', 'grey', 'white', 'black', 'ginger'],
  fish: ['ginger', 'blue', 'yellow', 'white', 'grey'],
  reptile: ['green', 'brown', 'sand', 'grey'],
  horse: ['brown', 'black', 'sand', 'grey', 'white'],
  custom: ['ginger', 'brown', 'sand', 'grey', 'black', 'white'],
};
export const coatOf = (species: PetSpecies, coat?: PetCoat): PetCoat => (coat && COATS[species].includes(coat) ? coat : COATS[species][0]);

/** Whoever has no colour yet looks different from the one before, so that all can be told apart. */
export function mateCoat(species: PetSpecies, coats: readonly (PetCoat | undefined)[], i: number): PetCoat {
  const own = (c: PetCoat | undefined, n: number) => c ?? (n ? undefined : coatOf(species));
  const set = own(coats[i], i);
  if (set) return coatOf(species, set);
  const taken = new Set(coats.map((c, n) => own(c, n) && coatOf(species, own(c, n))));
  const free = COATS[species].filter((c) => !taken.has(c));
  const before = coats.slice(0, i).filter((c, n) => !own(c, n)).length;
  return free[before] ?? COATS[species][i % COATS[species].length];
}
/** The colours of everyone who lives in this home. */
export function homeCoats(pet: PetProfile): PetCoat[] {
  const mates = petMates(pet);
  const coats = mates.map((m) => m.coat);
  return mates.length
    ? coats.map((_, i) => (i ? mateCoat(pet.species, coats, i) : coatOf(pet.species, coats[0] ?? pet.coat)))
    : [coatOf(pet.species, pet.coat)];
}

const Eye = ({ x, y, r = 5 }: { x: number; y: number; r?: number }) => (
  <g className="pet-eye">
    <circle cx={x} cy={y} r={r + 1.8} className="light" />
    <g className="pet-pupil">
      <circle cx={x} cy={y} r={r} className="ink" />
      <circle cx={x + r * 0.35} cy={y - r * 0.4} r={r * 0.32} className="shine" />
    </g>
  </g>
);

/** The animal itself, eyes around the origin, about 100 units wide. Colours come from the coat (pets.css). */
export function PetFigure({ species }: { species: PetSpecies }) {
  if (species === 'dog')
    return (
      <>
        <path className="fur" d="M-38-14C-38-42-20-52 0-52s38 10 38 38v18C38 28 22 42 0 42s-38-14-38-38Z" />
        <path className="light" d="M-6-50c2 18 2 30-3 40 6-3 12-3 18 0-5-10-5-22-3-40Z" />
        <g className="pet-ear">
          <path className="dark" d="M-30-42c-20-3-30 14-28 40 1 15 14 19 20 7 6-13 7-31 8-47Z" />
        </g>
        <g className="pet-ear right">
          <path className="dark" d="M30-42c20-3 30 14 28 40-1 15-14 19-20 7-6-13-7-31-8-47Z" />
        </g>
        <path className="light" d="M-24 20C-24 6-12 1 0 1s24 5 24 19-10 22-24 22-24-8-24-22Z" />
        <path className="pet-tongue" d="M-6 29h12v9a6 6 0 0 1-12 0Z" />
        <path className="line" d="M0 18v8m-11 1q5.5 5 11-1 5.5 6 11 1" />
        <path className="ink" d="M-9 9c0-4 18-4 18 0 0 5-5 9-9 9s-9-4-9-9Z" />
        <Eye x={-17} y={-8} />
        <Eye x={17} y={-8} />
      </>
    );
  if (species === 'cat')
    return (
      <>
        <g className="pet-ear">
          <path className="fur" d="M-42-14l-1-40c0-4 4-5 7-2l24 20Z" />
          <path className="blush" d="M-36-26l-1-20 13 12Z" />
        </g>
        <g className="pet-ear right">
          <path className="fur" d="M42-14l1-40c0-4-4-5-7-2l-24 20Z" />
          <path className="blush" d="M36-26l1-20-13 12Z" />
        </g>
        <path className="fur" d="M-44-4c0-24 18-36 44-36S44-28 44-4 28 40 0 40-44 20-44-4Z" />
        <path className="dark" d="M-3-40h6l-3 18Zm-13 2 5 0 0 13Zm32 0-5 0 0 13ZM-44-4l15 3-14 4Zm88 0-15 3 14 4Z" />
        <path className="light" d="M-19 20c0-9 10-11 19-11s19 2 19 11-8 17-19 17-19-8-19-17Z" />
        <path className="pet-tongue" d="M-5 25H5v7a5 5 0 0 1-10 0Z" />
        <path className="line thin" d="M-24 14l-25-4m25 11-24 5M24 14l25-4M24 21l24 5" />
        <path className="line" d="M0 16v6m-9 1q4.5 4 9-1 4.5 5 9 1" />
        <path className="nose" d="M-6 11H6l-6 6Z" />
        <Eye x={-19} y={-5} r={5.5} />
        <Eye x={19} y={-5} r={5.5} />
      </>
    );
  if (species === 'small')
    return (
      <>
        <g className="pet-ear">
          <path className="fur" d="M-12-28c-14-12-22-30-17-42 5-9 17-3 21 12 3 11 3 22 1 30Z" />
          <path className="blush" d="M-14-36c-8-10-12-20-9-28 5-2 11 8 12 26Z" />
        </g>
        <g className="pet-ear right">
          <path className="fur" d="M12-28c14-12 22-30 17-42-5-9-17-3-21 12-3 11-3 22-1 30Z" />
          <path className="blush" d="M14-36c8-10 12-20 9-28-5-2-11 8-12 26Z" />
        </g>
        <path className="fur" d="M-42 6c0-26 18-40 42-40S42-20 42 6 26 40 0 40-42 30-42 6Z" />
        <path className="light" d="M-24 23c0-9 13-9 24-9s24 0 24 9-11 16-24 16-24-7-24-16Z" />
        <path className="shine" d="M-6 24H6v8q-6 4-12 0Z" />
        <path className="line" d="M0 17v7m-9 0q4.5 4 9 0 4.5 4 9 0M0 25v7" />
        <path className="nose" d="M-5 12H5l-5 6Z" />
        <Eye x={-22} y={-2} />
        <Eye x={22} y={-2} />
      </>
    );
  if (species === 'horse')
    return (
      <>
        <g className="pet-ear">
          <path className="fur" d="M-26-38l-5-26c7 1 17 11 18 23Z" />
        </g>
        <g className="pet-ear right">
          <path className="fur" d="M26-38l5-26c-7 1-17 11-18 23Z" />
        </g>
        <path className="fur" d="M-31-20c0-20 14-28 31-28s31 8 31 28c0 14-5 24-7 38-2 17-10 26-24 26s-22-9-24-26c-2-14-7-24-7-38Z" />
        <path className="light" d="M-4-36h8l4 40h-16Z" />
        <path
          className="dark"
          d="M-15-49C-6-62 14-60 17-48 12-36 7-27 3-14-1-26-8-37-15-49ZM-25 20c5-9 45-9 50 0 0 17-11 25-25 25s-25-8-25-25Z"
        />
        <path className="ink" d="M-14 24q5-5 8 1-4 5-8-1Zm28 0q-5-5-8 1 4 5 8-1Z" />
        <path className="line" d="M-10 37q10 5 20 0" />
        <Eye x={-21} y={-12} />
        <Eye x={21} y={-12} />
      </>
    );
  if (species === 'bird')
    return (
      <>
        <g className="pet-tail">
          <path className="dark" d="M-10 38l-9 34q-2 6 4 3L8 42Z" />
        </g>
        <path className="fur" d="M-26 18C-30-8-26-44 2-44c22 0 28 15 27 31C28 14 18 48-2 48-16 48-24 36-26 18Z" />
        <path className="light" d="M2-44c22 0 28 15 27 31 0 6-6 11-14 11C-2-2-13-14-13-30-9-39-4-44 2-44Z" />
        <path className="dark" d="M-28 4c10-7 25 0 26 16 0 12-9 22-20 22-6-9-9-24-6-38Z" />
        <path className="line thin" d="M-22 14q8 4 14 0m-14 9q7 4 14 0m-11 9q5 3 9 0" />
        <path className="beak" d="M25-23c9 0 13 5 11 14-6 0-12-2-14-6Z" />
        <Eye x={11} y={-24} r={4.2} />
      </>
    );
  if (species === 'fish')
    return (
      <>
        <g className="pet-tail">
          <path className="dark" d="M-22 0c-12-18-26-22-32-18 5 9 6 27 0 36 6 4 20 0 32-18Z" />
        </g>
        <path className="dark" d="M-8-22c8-12 22-12 28-8l-6 14Zm4 44c5 9 14 11 20 7l-5-13Z" />
        <path className="fur" d="M-28 0C-14-24 10-30 30-18c10 6 16 13 16 18s-6 12-16 18C10 30-14 24-28 0Z" />
        <path className="light" d="M8-25c-8 15-8 35 0 50 5 0 10-1 14-3-7-14-7-30 0-44-4-2-9-3-14-3Z" />
        <path className="line thin" d="M43 4q-5 4-9 2" />
        <Eye x={31} y={-5} r={4.2} />
      </>
    );
  if (species === 'reptile')
    return (
      <>
        <g className="pet-tail">
          <path className="dark" d="M-32 10c-22 0-34 12-28 24 3 6 10 3 8-3-3-8 8-13 22-10Z" />
        </g>
        <path className="dark" d="M-20 14l-9 22h13l5-19Zm30 0 5 22h13L18 14Z" />
        <path className="fur" d="M-38 12c6-20 28-24 42-26C10-30 24-36 38-30c14 6 16 20 6 26-9 5-12 4-16 11-6 11-28 17-66 5Z" />
        <path className="light" d="M44-4C36 1 31 2 28 7 24 14 8 20-14 18 6 12 14 4 22-6c6-6 14-1 22 2Z" />
        <path className="dark" d="M-24 2a4 4 0 1 0 .1 0Zm13-9a4 4 0 1 0 .1 0Zm14-1a3.5 3.5 0 1 0 .1 0Z" />
        <path className="pet-tongue" d="M48-12l15 1 5-4m-5 4 5 4" fill="none" />
        <Eye x={32} y={-21} r={4.5} />
      </>
    );
  return (
    <>
      <circle className="fur" cx={-31} cy={-32} r={15} />
      <circle className="fur" cx={31} cy={-32} r={15} />
      <circle className="blush" cx={-31} cy={-32} r={8} />
      <circle className="blush" cx={31} cy={-32} r={8} />
      <path className="fur" d="M-46 2c0-28 20-42 46-42S46-26 46 2 28 42 0 42-46 30-46 2Z" />
      <path className="light" d="M-28 20C-28 8-14 6 0 6s28 2 28 14-12 21-28 21-28-9-28-21Z" />
      <path className="pet-tongue" d="M-5 25H5v6a5 5 0 0 1-10 0Z" />
      <path className="line" d="M0 16v7m-9 1q4.5 4 9-1 4.5 5 9 1" />
      <path className="nose" d="M-6 10H6l-6 6Z" />
      <Eye x={-19} y={-6} />
      <Eye x={19} y={-6} />
    </>
  );
}

const FRAME: Record<PetSpecies, string> = {
  dog: '-62 -62 124 114',
  cat: '-58 -64 116 114',
  small: '-52 -78 104 126',
  horse: '-50 -70 100 122',
  bird: '-54 -54 112 134',
  fish: '-60 -46 112 92',
  reptile: '-70 -48 142 96',
  custom: '-54 -54 108 104',
};

export function PetFace({ species, coat, size = 48 }: { species: PetSpecies; coat?: PetCoat; size?: number }) {
  return (
    <svg className={`pet-art coat-${coatOf(species, coat)}`} width={size} height={size} viewBox={FRAME[species]} aria-hidden>
      <PetFigure species={species} />
    </svg>
  );
}
