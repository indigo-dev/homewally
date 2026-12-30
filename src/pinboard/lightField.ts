import { wavePower, waveRadius } from './motion';

/** Distance of the dots, in step with `.todo-plane` in pinboard.css. */
const DOT = 22;
const REACH = 130;
const BAND = 34;
const SHIFT = 5;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Lamp {
  /** where the note is now (board px); null when it has come to rest */
  read: (now: number) => Box | null;
  box: Box;
  colors: string[];
  glow: number;
}
interface Wave {
  x: number;
  y: number;
  start: number;
  power: number;
  color: string;
}

/**
 * The dots of the board as a field of light: they glow in the colour of a moving note, step aside and calm down again.
 * Draws only the glowing dots, and only while something glows. A board at rest costs nothing.
 */
export function createLightField(canvas: HTMLCanvasElement, scroller: HTMLElement) {
  const ctx = canvas.getContext('2d');
  const lamps = new Map<string, Lamp>();
  let waves: Wave[] = [];
  let palette: string[] = [];
  let width = 0;
  let height = 0;
  let cols = 0;
  let energy = new Float32Array(0);
  let hue = new Uint8Array(0);
  let frame = 0;
  let last = 0;

  const resize = () => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    cols = Math.ceil(width / DOT) + 1;
    energy = new Float32Array(0);
    hue = new Uint8Array(0);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  /** The board grows downwards with its notes. */
  const provide = (rows: number) => {
    if (rows * cols <= energy.length) return;
    const e = new Float32Array(rows * cols);
    e.set(energy);
    energy = e;
    const h = new Uint8Array(rows * cols);
    h.set(hue);
    hue = h;
  };
  const colorIndex = (color: string) => {
    const i = palette.indexOf(color);
    return i >= 0 ? i : palette.push(color) - 1;
  };

  const draw = (now: number) => {
    frame = 0;
    if (!ctx) return;
    const dt = Math.min(50, Math.max(1, now - last));
    last = now;
    let busy = false;
    for (const [id, lamp] of lamps) {
      const box = lamp.read(now);
      if (box) lamp.box = box;
      lamp.glow += ((box ? 1 : 0) - lamp.glow) * (1 - Math.exp(-dt / 110));
      if (!box && lamp.glow < 0.02) lamps.delete(id);
      else busy = true;
    }
    waves = waves.filter((w) => now < w.start || wavePower(w.power, now - w.start) > 0);
    if (waves.length) busy = true;

    const running = waves
      .filter((w) => now >= w.start)
      .map((w) => ({ ...w, r: waveRadius(now - w.start), p: wavePower(w.power, now - w.start), hue: colorIndex(w.color) }));
    const lit = [...lamps.values()].map((l) => ({ ...l, hues: l.colors.map(colorIndex) }));
    const fade = Math.exp(-dt / 220);
    const top = scroller.scrollTop;
    const left = scroller.scrollLeft;
    const first = Math.max(0, Math.floor(top / DOT));
    const end = Math.ceil((top + height) / DOT) + 1;
    provide(end);
    ctx.clearRect(0, 0, width, height);
    for (let j = first; j < end; j++) {
      for (let i = 0; i < cols; i++) {
        const at = j * cols + i;
        const x = i * DOT;
        const y = j * DOT;
        let e = energy[at] * fade;
        let ox = 0;
        let oy = 0;
        let covered = false;
        for (const { box, glow, hues } of lit) {
          const dx = Math.max(box.x - x, 0, x - box.x - box.w);
          const dy = Math.max(box.y - y, 0, y - box.y - box.h);
          if (dx > REACH || dy > REACH) continue;
          // glass styles are see-through: no light behind the text
          if (!dx && !dy) covered = true;
          const v = Math.exp(-Math.hypot(dx, dy) / 38) * glow;
          if (v > e) {
            e = v;
            const side = Math.floor(((x - box.x) / box.w) * hues.length);
            hue[at] = hues[Math.max(0, Math.min(hues.length - 1, side))];
          }
          const mx = x - box.x - box.w / 2;
          const my = y - box.y - box.h / 2;
          const m = Math.hypot(mx, my) || 1;
          ox += (mx / m) * v * SHIFT;
          oy += (my / m) * v * SHIFT;
        }
        for (const w of running) {
          const mx = x - w.x;
          const my = y - w.y;
          const m = Math.hypot(mx, my) || 1;
          const v = (1 - Math.abs(m - w.r) / BAND) * w.p;
          if (v <= 0) continue;
          if (v > e) {
            e = v;
            hue[at] = w.hue;
          }
          ox += (mx / m) * v * SHIFT;
          oy += (my / m) * v * SHIFT;
        }
        if (e < 0.03) {
          energy[at] = 0;
          continue;
        }
        energy[at] = e;
        busy = true;
        if (covered) continue;
        ctx.globalAlpha = Math.min(1, 0.15 + e);
        ctx.fillStyle = palette[hue[at]];
        ctx.beginPath();
        ctx.arc(x - left + ox, y - top + oy, 1 + e * 3.2, 0, 7);
        ctx.fill();
      }
    }
    if (busy) frame = requestAnimationFrame(draw);
    else {
      energy.fill(0);
      palette = [];
    }
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  return {
    /** Lets a note shine for as long as `read` knows where it is. */
    shine(id: string, colors: string[], box: Box, read: Lamp['read']) {
      lamps.set(id, { read, box, colors, glow: lamps.get(id)?.glow ?? 0 });
      wake();
    },
    wave(box: Box, colors: string[], power: number, delay = 0) {
      const start = performance.now() + delay;
      waves.push({ x: box.x + box.w / 2, y: box.y + box.h / 2, start, power, color: colors[0] });
      wake();
    },
    destroy() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      lamps.clear();
      waves = [];
    },
  };
}

export type LightField = ReturnType<typeof createLightField>;
