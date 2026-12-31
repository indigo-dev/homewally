import { MG_H, MG_RAIL, MG_W, millBlades, type GolfCourse, type Windmill } from './logic/minigolf';
import type { MinigolfTheme } from './store';

/* How a lane looks. The ground is painted once per lane; only sails, balls and flag are drawn in every frame. */

export interface MinigolfVisual {
  frame: [string, string];
  turf: [string, string, string];
  bumper: string;
  bumperStroke: string;
  gate: string;
  gateStroke: string;
  flag: string;
  material: MinigolfTheme;
  /** hedges in the parts that do not belong to the lane */
  bush: [string, string];
}

export const MINIGOLF_VISUALS: Record<MinigolfTheme, MinigolfVisual> = {
  modern: {
    frame: ['#1e293b', '#0f172a'],
    turf: ['#10b981', '#059669', '#047857'],
    bumper: '#334155',
    bumperStroke: 'rgba(255,255,255,0.32)',
    gate: '#f97316',
    gateStroke: '#fed7aa',
    flag: '#fb7185',
    material: 'modern',
    bush: ['#065f46', '#34d399'],
  },
  club: {
    frame: ['#14532d', '#052e16'],
    turf: ['#22c55e', '#16a34a', '#15803d'],
    bumper: '#e2e8f0',
    bumperStroke: '#64748b',
    gate: '#ef4444',
    gateStroke: '#fecaca',
    flag: '#ef4444',
    material: 'club',
    bush: ['#14532d', '#4ade80'],
  },
  dune: {
    frame: ['#44403c', '#292524'],
    turf: ['#84cc16', '#65a30d', '#4d7c0f'],
    bumper: '#78716c',
    bumperStroke: 'rgba(254,243,199,0.45)',
    gate: '#f59e0b',
    gateStroke: '#fef08a',
    flag: '#f97316',
    material: 'dune',
    bush: ['#57534e', '#d6a55c'],
  },
  night: {
    frame: ['#0b1224', '#020617'],
    turf: ['#0f172a', '#0a1026', '#050816'],
    bumper: '#06b6d4',
    bumperStroke: '#67e8f9',
    gate: '#ec4899',
    gateStroke: '#fbcfe8',
    flag: '#22d3ee',
    material: 'night',
    bush: ['#312e81', '#818cf8'],
  },
};

const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | CanvasGradient) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

/** Hills, hollows, leaning green and jumps: light comes from the upper left, as everywhere on the lane. */
function paintRelief(ctx: CanvasRenderingContext2D, course: GolfCourse, th: MinigolfVisual) {
  const night = th.material === 'night';
  const light = night ? '103, 232, 249' : '255, 255, 255';
  const shade = night ? '236, 72, 153' : '0, 30, 20';
  for (const sl of course.slopes ?? []) {
    const len = Math.hypot(sl.ax, sl.ay) || 1;
    const dx = sl.ax / len;
    const dy = sl.ay / len;
    const mx = sl.x + sl.w / 2;
    const my = sl.y + sl.h / 2;
    const half = (Math.abs(dx) * sl.w + Math.abs(dy) * sl.h) / 2;
    const g = ctx.createLinearGradient(mx - dx * half, my - dy * half, mx + dx * half, my + dy * half);
    g.addColorStop(0, `rgba(${light}, 0.26)`);
    g.addColorStop(1, `rgba(${shade}, 0.26)`);
    ctx.fillStyle = g;
    ctx.fillRect(sl.x, sl.y, sl.w, sl.h);
    // little arrows pointing downhill
    ctx.strokeStyle = `rgba(${light}, 0.34)`;
    ctx.lineWidth = 0.7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let x = sl.x + 7; x < sl.x + sl.w - 3; x += 12)
      for (let y = sl.y + 7; y < sl.y + sl.h - 3; y += 12) {
        ctx.moveTo(x - dx * 1.4 - dy * 2, y - dy * 1.4 + dx * 2);
        ctx.lineTo(x + dx * 1.2, y + dy * 1.2);
        ctx.lineTo(x - dx * 1.4 + dy * 2, y - dy * 1.4 - dx * 2);
      }
    ctx.stroke();
  }
  for (const h of course.hills) {
    const up = h.push > 0;
    const off = h.r * 0.38 * (up ? 1 : -1);
    const g = ctx.createRadialGradient(h.x - off, h.y - off, 0, h.x, h.y, h.r);
    g.addColorStop(0, up ? `rgba(${light}, 0.42)` : `rgba(${shade}, 0.4)`);
    g.addColorStop(0.55, up ? `rgba(${light}, 0.08)` : `rgba(${shade}, 0.16)`);
    g.addColorStop(0.82, up ? `rgba(${shade}, 0.2)` : `rgba(${light}, 0.12)`);
    g.addColorStop(1, `rgba(${shade}, 0)`);
    dot(ctx, h.x, h.y, h.r, g);
    // contour lines as on a map
    ctx.strokeStyle = `rgba(${light}, ${night ? 0.4 : 0.2})`;
    ctx.lineWidth = 0.45;
    for (const f of [0.34, 0.62, 0.9]) {
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r * f, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const r of course.ramps ?? []) {
    const from = r.dir > 0 ? r.x : r.x + r.w;
    const to = r.dir > 0 ? r.x + r.w : r.x;
    const g = ctx.createLinearGradient(from, 0, to, 0);
    g.addColorStop(0, `rgba(${light}, 0.05)`);
    g.addColorStop(1, night ? 'rgba(236, 72, 153, 0.6)' : 'rgba(253, 224, 71, 0.75)');
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(to - (r.dir > 0 ? 0 : 2.4), r.y + 0.8, 2.4, r.h);
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(to, r.y);
    ctx.lineTo(to, r.y + r.h);
    for (const at of [0.35, 0.62]) {
      const x = from + (to - from) * at;
      const y = r.y + r.h / 2;
      ctx.moveTo(x - r.dir * 1.6, y - 3.4);
      ctx.lineTo(x + r.dir * 1.6, y);
      ctx.lineTo(x - r.dir * 1.6, y + 3.4);
    }
    ctx.stroke();
  }
}

/** Planted parts beside the lane. The bushes stand where they always stand. */
function paintCuts(ctx: CanvasRenderingContext2D, course: GolfCourse, th: MinigolfVisual) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(MG_RAIL, MG_RAIL, MG_W - MG_RAIL * 2, MG_H - MG_RAIL * 2);
  ctx.clip();
  for (const c of course.cuts) {
    // grown over the rail where the part touches it, so that only the side towards the lane gets an edge
    const x0 = c.x <= MG_RAIL ? c.x - 4 : c.x;
    const y0 = c.y <= MG_RAIL ? c.y - 4 : c.y;
    const x1 = c.x + c.w >= MG_W - MG_RAIL ? c.x + c.w + 4 : c.x + c.w;
    const y1 = c.y + c.h >= MG_H - MG_RAIL ? c.y + c.h + 4 : c.y + c.h;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.roundRect(x0 + 0.8, y0 + 1.1, x1 - x0, y1 - y0, 3);
    ctx.fill();
    ctx.fillStyle = th.frame[0];
    ctx.beginPath();
    ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 3);
    ctx.fill();
    ctx.strokeStyle = th.bumperStroke;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  for (const c of course.cuts) {
    const cols = Math.max(1, Math.floor(c.w / 11));
    const rows = Math.max(1, Math.floor(c.h / 11));
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const seed = Math.abs(Math.sin((c.x + i * 7.3) * 12.9 + (c.y + j * 4.1) * 78.2)) % 1;
        const r = 2.3 + seed * 1.9;
        const x = c.x + ((i + 0.5) * c.w) / cols + (seed - 0.5) * 3;
        const y = c.y + ((j + 0.5) * c.h) / rows + (0.5 - seed) * 3;
        dot(ctx, x + 0.6, y + 0.9, r, 'rgba(0,0,0,0.25)');
        dot(ctx, x, y, r, th.bush[0]);
        dot(ctx, x - r * 0.25, y - r * 0.3, r * 0.6, th.bush[1]);
      }
  }
  ctx.restore();
}

export function paintGround(ctx: CanvasRenderingContext2D, course: GolfCourse, th: MinigolfVisual) {
  // Modern architectural border (no traditional brown wood)
  const frameGrad = ctx.createLinearGradient(0, 0, MG_W, MG_H);
  frameGrad.addColorStop(0, th.frame[0]);
  frameGrad.addColorStop(1, th.frame[1]);
  ctx.fillStyle = frameGrad;
  ctx.beginPath();
  ctx.roundRect(0, 0, MG_W, MG_H, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 0.6;
  ctx.stroke();

  // Fresh modern putting surface
  const turfGrad = ctx.createLinearGradient(MG_RAIL, MG_RAIL, MG_W - MG_RAIL, MG_H - MG_RAIL);
  turfGrad.addColorStop(0, th.turf[0]);
  turfGrad.addColorStop(0.55, th.turf[1]);
  turfGrad.addColorStop(1, th.turf[2]);
  ctx.fillStyle = turfGrad;
  ctx.beginPath();
  ctx.roundRect(MG_RAIL, MG_RAIL, MG_W - MG_RAIL * 2, MG_H - MG_RAIL * 2, 4);
  ctx.fill();

  // Subtle surface texture: cyber grid for neon night, mown strips for club, dot matrix otherwise
  if (th.material === 'night') {
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.1)';
    ctx.lineWidth = 0.35;
    for (let gx = MG_RAIL + 10; gx < MG_W - MG_RAIL; gx += 10) {
      ctx.beginPath();
      ctx.moveTo(gx, MG_RAIL);
      ctx.lineTo(gx, MG_H - MG_RAIL);
      ctx.stroke();
    }
    for (let gy = MG_RAIL + 10; gy < MG_H - MG_RAIL; gy += 10) {
      ctx.beginPath();
      ctx.moveTo(MG_RAIL, gy);
      ctx.lineTo(MG_W - MG_RAIL, gy);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(MG_RAIL, MG_RAIL, MG_W - MG_RAIL * 2, MG_H - MG_RAIL * 2, 4);
    ctx.stroke();
  } else if (th.material === 'club') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    for (let sx = MG_RAIL; sx < MG_W - MG_RAIL; sx += 16) {
      ctx.fillRect(sx, MG_RAIL, Math.min(8, MG_W - MG_RAIL - sx), MG_H - MG_RAIL * 2);
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    for (let gx = MG_RAIL + 8; gx < MG_W - MG_RAIL; gx += 12) {
      for (let gy = MG_RAIL + 8; gy < MG_H - MG_RAIL; gy += 12) {
        ctx.moveTo(gx + 0.45, gy);
        ctx.arc(gx, gy, 0.45, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }
  ctx.strokeStyle = th.material === 'night' ? 'rgba(103, 232, 249, 0.7)' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 0.55;
  ctx.beginPath();
  ctx.roundRect(MG_RAIL, MG_RAIL, MG_W - MG_RAIL * 2, MG_H - MG_RAIL * 2, 4);
  ctx.stroke();

  paintRelief(ctx, course, th);

  // Sculpted warm travertine sand bunkers
  for (const b of course.sand) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.roundRect(b.x + 0.5, b.y + 0.7, b.w, b.h, 5);
    ctx.fill();

    const sandGrad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    sandGrad.addColorStop(0, '#fef3c7');
    sandGrad.addColorStop(1, '#fde68a');
    ctx.fillStyle = sandGrad;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }

  // Translucent azure water lagoons with clean shoreline highlight
  for (const w of course.water) {
    const waterGrad = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
    waterGrad.addColorStop(0, '#38bdf8');
    waterGrad.addColorStop(1, '#0284c7');
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.roundRect(w.x, w.y, w.w, w.h, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.75)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(w.x + 4, w.y + w.h * 0.38);
    ctx.quadraticCurveTo(w.x + w.w * 0.5, w.y + w.h * 0.25, w.x + w.w - 4, w.y + w.h * 0.38);
    ctx.moveTo(w.x + 5, w.y + w.h * 0.68);
    ctx.quadraticCurveTo(w.x + w.w * 0.5, w.y + w.h * 0.55, w.x + w.w - 5, w.y + w.h * 0.68);
    ctx.stroke();
  }

  paintCuts(ctx, course, th);
}

/** The windmill from above: four sails and a hub. */
export function paintMill(ctx: CanvasRenderingContext2D, mill: Windmill, time: number, th: MinigolfVisual) {
  const tips = millBlades(mill, time);
  for (const [dx, dy, color, width] of [
    [1, 1.5, 'rgba(0,0,0,0.28)', 3],
    [0, 0, th.gate, 3],
    [0, 0, th.gateStroke, 0.9],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const p of tips) {
      ctx.moveTo(mill.x + dx, mill.y + dy);
      ctx.lineTo(p.x + dx, p.y + dy);
    }
    ctx.stroke();
  }
  dot(ctx, mill.x, mill.y, 3.4, th.gate);
  dot(ctx, mill.x, mill.y, 1.7, th.gateStroke);
}
