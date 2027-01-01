import type { ThingKind, ToneId } from './things';

/**
 * The big pictures of "Kleine Dinge": coloured areas that are never drawn themselves. They only say where the
 * little things lie and in which colour, so the fish or the balloon appears out of the things alone.
 */
export type PictureId = 'fish' | 'whale' | 'snail' | 'butterfly' | 'balloon' | 'rocket' | 'icecream' | 'flower';

interface Area {
  tone: ToneId;
  pts: [number, number][];
  /** paints only where this colour is already: stripes, bellies, tips */
  on?: ToneId;
}
/** A single thing with a place of its own: an eye, a window, a rope. */
interface Fixture {
  kind: ThingKind;
  tone: ToneId;
  x: number;
  y: number;
  r: number;
  rot?: number;
}
export interface Picture {
  id: PictureId;
  w: number;
  h: number;
  areas: Area[];
  fixed: Fixture[];
}

const pairs = (v: number[]) => {
  const out: [number, number][] = [];
  for (let i = 0; i < v.length; i += 2) out.push([v[i], v[i + 1]]);
  return out;
};
const poly = (tone: ToneId, v: number[], on?: ToneId): Area => ({ tone, pts: pairs(v), on });
/** a closed, soft line through all the points */
const blob = (tone: ToneId, v: number[], on?: ToneId): Area => {
  const p = pairs(v);
  const n = p.length;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    for (let k = 0; k < 6; k++) {
      const t = k / 6;
      const at = (j: 0 | 1) =>
        b[j] + 0.5 * t * (c[j] - a[j] + t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (3 * (b[j] - c[j]) + d[j] - a[j])));
      pts.push([at(0), at(1)]);
    }
  }
  return { tone, pts, on };
};
const oval = (tone: ToneId, x: number, y: number, rx: number, ry = rx, rot = 0, on?: ToneId): Area => ({
  tone,
  on,
  pts: Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    const [u, v] = [Math.cos(a) * rx, Math.sin(a) * ry];
    return [x + u * Math.cos(rot) - v * Math.sin(rot), y + u * Math.sin(rot) + v * Math.cos(rot)] as [number, number];
  }),
});
/** the same figure smaller and elsewhere, as a part of a bigger scene */
const place = (p: Pick<Picture, 'areas' | 'fixed'>, x: number, y: number, s: number): Pick<Picture, 'areas' | 'fixed'> => ({
  areas: p.areas.map((a) => ({ ...a, pts: a.pts.map(([u, v]) => [x + u * s, y + v * s] as [number, number]) })),
  fixed: p.fixed.map((f) => ({ ...f, x: x + f.x * s, y: y + f.y * s, r: f.r * s })),
});

const fish: Picture = {
  id: 'fish',
  w: 150,
  h: 98,
  areas: [
    blob('orange', [46, 49, 28, 34, 5, 6, 2, 22, 12, 49, 2, 76, 5, 92, 28, 64]),
    blob('orange', [58, 28, 66, 4, 98, 1, 120, 22, 90, 34]),
    blob('orange', [70, 74, 66, 96, 90, 97, 106, 78, 90, 70]),
    oval('blue', 92, 49, 57, 34),
    blob('yellow', [58, 8, 72, 8, 66, 49, 72, 92, 58, 92, 52, 49], 'blue'),
    blob('yellow', [88, 8, 102, 8, 97, 49, 102, 92, 88, 92, 83, 49], 'blue'),
  ],
  fixed: [{ kind: 'button', tone: 'slate', x: 124, y: 40, r: 9 }],
};

const balloon: Picture = {
  id: 'balloon',
  w: 100,
  h: 152,
  areas: [
    blob('red', [50, 1, 82, 12, 99, 45, 88, 76, 64, 104, 36, 104, 12, 76, 1, 45, 18, 12]),
    oval('yellow', 50, 52, 33, 62, 0, 'red'),
    oval('teal', 50, 52, 13, 66, 0, 'yellow'),
    poly('brown', [33, 127, 67, 127, 63, 151, 37, 151]),
  ],
  fixed: [
    { kind: 'pencil', tone: 'slate', x: 38, y: 115.5, r: 11, rot: -0.9 },
    { kind: 'pencil', tone: 'slate', x: 62, y: 115.5, r: 11, rot: -0.67 },
  ],
};

const smallBalloon = place(balloon, 130, 54, 0.33);
const PICTURES: { shape: 'wide' | 'tall'; picture: Picture }[] = [
  { shape: 'wide', picture: fish },
  {
    shape: 'wide',
    picture: {
      id: 'whale',
      w: 156,
      h: 104,
      areas: [
        oval('teal', 28, 12, 15, 10, -0.3),
        oval('teal', 58, 12, 15, 10, 0.3),
        oval('teal', 43, 24, 6, 13),
        blob('violet', [120, 62, 126, 44, 112, 34, 106, 16, 124, 16, 134, 30, 142, 14, 155, 12, 154, 32, 142, 46, 138, 66]),
        blob('blue', [3, 70, 10, 48, 36, 35, 72, 36, 100, 54, 122, 58, 132, 50, 142, 58, 130, 82, 100, 99, 50, 103, 14, 94]),
        blob('teal', [-6, 76, 24, 82, 60, 84, 96, 80, 110, 96, 60, 116, 0, 112], 'blue'),
        blob('violet', [56, 72, 72, 70, 78, 84, 68, 98, 60, 88]),
      ],
      fixed: [{ kind: 'button', tone: 'slate', x: 27, y: 64, r: 6.5 }],
    },
  },
  {
    shape: 'wide',
    picture: {
      id: 'snail',
      w: 150,
      h: 100,
      areas: [
        blob('yellow', [1, 97, 22, 80, 60, 76, 96, 78, 112, 62, 112, 42, 124, 30, 142, 36, 146, 54, 138, 82, 122, 98, 60, 99]),
        poly('yellow', [116, 36, 109, 12, 115, 10, 124, 34]),
        poly('yellow', [131, 34, 137, 10, 143, 12, 139, 38]),
        oval('violet', 64, 46, 46, 44),
        oval('pink', 67, 48, 33, 31),
        oval('violet', 70, 50, 20, 19),
        oval('pink', 72, 52, 9),
      ],
      fixed: [
        { kind: 'button', tone: 'slate', x: 111, y: 7, r: 7 },
        { kind: 'button', tone: 'slate', x: 141, y: 7, r: 7 },
      ],
    },
  },
  {
    shape: 'wide',
    picture: {
      id: 'butterfly',
      w: 150,
      h: 104,
      areas: [
        blob('violet', [71, 50, 60, 22, 32, 1, 5, 6, 3, 34, 22, 56, 50, 60]),
        blob('violet', [79, 50, 90, 22, 118, 1, 145, 6, 147, 34, 128, 56, 100, 60]),
        blob('pink', [71, 56, 44, 60, 20, 74, 24, 98, 46, 102, 64, 84]),
        blob('pink', [79, 56, 106, 60, 130, 74, 126, 98, 104, 102, 86, 84]),
        oval('yellow', 30, 27, 13),
        oval('yellow', 120, 27, 13),
        oval('orange', 42, 80, 9),
        oval('orange', 108, 80, 9),
        oval('brown', 75, 58, 6.5, 36),
      ],
      fixed: [
        { kind: 'pencil', tone: 'brown', x: 66, y: 11, r: 11, rot: -1.25 },
        { kind: 'pencil', tone: 'brown', x: 84, y: 11, r: 11, rot: -0.32 },
      ],
    },
  },
  {
    shape: 'wide',
    picture: {
      id: 'balloon',
      w: 168,
      h: 106,
      areas: [
        ...place(balloon, 48, 0, 0.695).areas,
        ...smallBalloon.areas.map((a, i) => (i === 0 ? { ...a, tone: 'pink' as const } : a)).filter((_, i) => i === 0 || i === 3),
        blob('blue', [2, 74, 8, 62, 18, 62, 26, 52, 38, 58, 47, 66, 46, 78, 24, 81, 6, 81]),
        blob('blue', [122, 34, 124, 24, 136, 22, 144, 11, 157, 17, 167, 28, 164, 38, 142, 40, 126, 40]),
        blob('blue', [4, 24, 12, 14, 24, 10, 36, 20, 34, 29, 10, 31]),
      ],
      fixed: place(balloon, 48, 0, 0.695).fixed,
    },
  },
  { shape: 'tall', picture: balloon },
  {
    shape: 'tall',
    picture: {
      id: 'rocket',
      w: 96,
      h: 152,
      areas: [
        blob('red', [28, 70, 8, 90, 2, 120, 14, 118, 32, 106]),
        blob('red', [68, 70, 88, 90, 94, 120, 82, 118, 64, 106]),
        blob('orange', [32, 114, 48, 112, 64, 114, 66, 128, 48, 152, 30, 128]),
        oval('yellow', 48, 121, 9, 14, 0, 'orange'),
        blob('blue', [48, 0, 66, 24, 73, 62, 66, 108, 48, 111, 30, 108, 23, 62, 30, 24]),
        poly('red', [0, 0, 96, 0, 96, 30, 0, 30], 'blue'),
        poly('teal', [0, 86, 96, 86, 96, 98, 0, 98], 'blue'),
      ],
      fixed: [{ kind: 'clock', tone: 'yellow', x: 48, y: 56, r: 16 }],
    },
  },
  {
    shape: 'tall',
    picture: {
      id: 'icecream',
      w: 98,
      h: 156,
      areas: [
        poly('brown', [15, 82, 83, 82, 50, 156, 48, 156]),
        poly('orange', [0, 97, 98, 97, 98, 108, 0, 108], 'brown'),
        poly('orange', [0, 122, 98, 122, 98, 132, 0, 132], 'brown'),
        oval('pink', 28, 64, 27, 25),
        oval('teal', 70, 64, 27, 25),
        oval('yellow', 49, 37, 28, 25),
      ],
      fixed: [{ kind: 'cherry', tone: 'red', x: 49, y: 9, r: 13 }],
    },
  },
  {
    shape: 'tall',
    picture: {
      id: 'flower',
      w: 100,
      h: 152,
      areas: [
        poly('green', [45, 80, 55, 80, 55, 152, 45, 152]),
        oval('green', 28, 120, 25, 11, 0.6),
        oval('green', 72, 112, 25, 11, -0.6),
        ...Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          return oval(i % 2 ? 'red' : 'pink', 50 + Math.cos(a) * 31, 48 + Math.sin(a) * 30, 18, 15.5, a);
        }),
        oval('yellow', 50, 48, 17),
      ],
      fixed: [],
    },
  },
  {
    shape: 'tall',
    picture: {
      id: 'fish',
      w: 100,
      h: 152,
      areas: [
        ...place(fish, 1, 36, 0.655).areas,
        oval('teal', 75, 25, 11),
        oval('teal', 89, 8, 7.5),
        oval('teal', 57, 9, 8),
        blob('green', [5, 146, 7, 130, 1, 116, 12, 100, 21, 116, 19, 130, 23, 146]),
        blob('green', [27, 146, 27, 132, 32, 120, 28, 106, 41, 112, 44, 128, 41, 146]),
        blob('green', [75, 146, 76, 130, 70, 116, 82, 98, 92, 116, 90, 130, 94, 146]),
        blob('yellow', [1, 150, 2, 142, 26, 139, 52, 143, 78, 139, 98, 142, 99, 150, 50, 152]),
      ],
      fixed: [...place(fish, 1, 36, 0.655).fixed, { kind: 'star', tone: 'red', x: 58, y: 130, r: 12 }],
    },
  },
];

/** The next big picture for a screen of this shape, none of the round twice. */
export function choosePicture(aspect: number, seen: readonly PictureId[], rand: () => number): Picture {
  const fits = PICTURES.filter((p) => (p.shape === 'wide' ? aspect >= 0.87 : aspect <= 1.15)).map((p) => p.picture);
  const fresh = fits.filter((p) => !seen.includes(p.id));
  return fresh[Math.floor(rand() * fresh.length)];
}

const inside = (pts: readonly [number, number][], x: number, y: number) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
/** The colour of the picture in every cell of a grid, or nothing; `sx`/`sy` stretch it, `left`/`top` move it. */
export function paintPicture(
  p: Picture,
  grid: { cols: number; rows: number; cell: number },
  at: { left: number; top: number; sx: number; sy: number },
): (ToneId | null)[] {
  const tones: (ToneId | null)[] = Array.from({ length: grid.cols * grid.rows }, () => null);
  for (const a of p.areas) {
    const pts = a.pts.map(([x, y]) => [at.left + x * at.sx, at.top + y * at.sy] as [number, number]);
    const from = (k: 0 | 1) => Math.max(0, Math.floor(Math.min(...pts.map((q) => q[k])) / grid.cell));
    const to = (k: 0 | 1, n: number) => Math.min(n - 1, Math.ceil(Math.max(...pts.map((q) => q[k])) / grid.cell));
    for (let row = from(1); row <= to(1, grid.rows); row++)
      for (let col = from(0), end = to(0, grid.cols); col <= end; col++) {
        const i = row * grid.cols + col;
        if ((!a.on || a.on === tones[i]) && inside(pts, (col + 0.5) * grid.cell, (row + 0.5) * grid.cell)) tones[i] = a.tone;
      }
  }
  return tones;
}
