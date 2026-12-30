import { mixScene, type Scene } from '../lib/weatherScene';

/** Without a touch the window comes to rest; a wall tablet must not animate all day. */
export const SKY_REST_MS = 25_000;
const BREATH_HOLD_MS = 450;
const BREATH_LAST_MS = 9_000;
const REFOG_STEP_MS = 250;
const WIPE = 26;

export interface SkyWindow {
  /** Ease towards a scene. `follow` sticks closely to a finger that is dragging through the day. */
  show: (scene: Scene, follow?: boolean) => void;
  /** Height of the edge on which snow settles, in px from the top. */
  ledge: (y: number, left: number, right: number) => void;
  dispose: () => void;
}

interface Drop {
  x: number;
  y: number;
  r: number;
  /** size at which it starts to run */
  full: number;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Ice crystals growing inwards from the edges of the pane, sorted so that the first ones sit at the rim. */
function crystals(w: number, h: number) {
  const lines: [number, number, number, number, number][] = [];
  const grow = (x: number, y: number, angle: number, length: number, depth: number, from: number) => {
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const nx = x + (Math.cos(angle) * length) / steps;
      const ny = y + (Math.sin(angle) * length) / steps;
      const far = from + (length * (i + 1)) / steps;
      lines.push([x, y, nx, ny, far]);
      if (depth > 0) {
        for (const side of [-1, 1]) grow(nx, ny, angle + side * 1.05, (length * (1 - i / steps)) / 2.6, depth - 1, far);
      }
      x = nx;
      y = ny;
    }
  };
  const reach = Math.min(w, h) * 0.42;
  const seeds = 9;
  for (let i = 0; i < seeds; i++) {
    const f = (i + 0.5) / seeds;
    const wobble = Math.sin(i * 12.9) * 0.45;
    const size = reach * (0.55 + 0.45 * Math.abs(Math.sin(i * 7.3)));
    grow(w * (0.4 + 0.6 * f), 0, Math.PI / 2 + wobble, size * 0.7, 2, 0);
    grow(w, h * f, Math.PI + wobble, size, 2, 0);
  }
  return lines.sort((a, b) => a[4] - b[4]);
}

/**
 * The sky behind the reading, seen through a pane of glass. Draws the sky, then what sits on the glass.
 * The pane can be wiped with a finger; holding a finger still breathes on it.
 */
export function createSkyWindow(canvas: HTMLCanvasElement, host: HTMLElement, still: boolean): SkyWindow {
  const ctx = canvas.getContext('2d');
  /** condensation: opaque where the pane is misted, empty where it was wiped */
  const mist = document.createElement('canvas');
  const mistCtx = mist.getContext('2d');
  const breath = document.createElement('canvas');
  const breathCtx = breath.getContext('2d');
  let w = 0;
  let h = 0;
  let now: Scene | null = null;
  let target: Scene | null = null;
  let follow = false;
  let edge = { y: 0, left: 0, right: 0 };
  let drops: Drop[] = [];
  let rain: [number, number, number][] = [];
  let flakes: [number, number, number, number][] = [];
  let ice: ReturnType<typeof crystals> = [];
  let frame = 0;
  let last = 0;
  let clock = 0;
  let pace = 1;
  let awake = performance.now();
  let refog = 0;
  let flash = 0;
  let nextFlash = 6_000;
  let breathing = 0;
  let finger: { id: number; x: number; y: number; since: number; moved: boolean; breathed: boolean } | null = null;

  const newDrop = (anywhere: boolean): Drop => ({
    x: Math.random() * w,
    y: Math.random() * h * (anywhere ? 1 : 0.7),
    r: anywhere ? 1 + Math.random() * 2.4 : 0.6,
    full: 2.8 + Math.random() * 2.6,
  });

  const fillMist = () => {
    if (!mistCtx) return;
    mistCtx.globalCompositeOperation = 'source-over';
    mistCtx.globalAlpha = 1;
    mistCtx.fillStyle = '#e8eef4';
    mistCtx.fillRect(0, 0, w, h);
  };

  const resize = () => {
    const nw = host.clientWidth;
    const nh = host.clientHeight;
    if (!nw || !nh || (nw === w && nh === h)) return;
    w = nw;
    h = nh;
    const ratio = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const layer of [mist, breath]) {
      layer.width = w;
      layer.height = h;
    }
    fillMist();
    breathing = 0;
    const area = (w * h) / 100_000;
    drops = Array.from({ length: Math.round(44 * area) }, () => newDrop(true));
    rain = Array.from({ length: Math.round(80 * area) }, () => [Math.random() * w, Math.random() * h, 0.6 + Math.random() * 0.7]);
    flakes = Array.from({ length: Math.round(60 * area) }, () => [
      Math.random() * w,
      Math.random() * h,
      1 + Math.random() * 2,
      Math.random() * 7,
    ]);
    ice = crystals(w, h);
    wake();
  };

  const dab = (layer: CanvasRenderingContext2D | null, x: number, y: number, r: number, mode: GlobalCompositeOperation, color: string) => {
    if (!layer) return;
    const g = layer.createRadialGradient(x, y, r * 0.35, x, y, r);
    g.addColorStop(0, `rgba(${color},1)`);
    g.addColorStop(1, `rgba(${color},0)`);
    layer.globalAlpha = 1;
    layer.globalCompositeOperation = mode;
    layer.fillStyle = g;
    layer.beginPath();
    layer.arc(x, y, r, 0, Math.PI * 2);
    layer.fill();
    layer.globalCompositeOperation = 'source-over';
  };
  const wipe = (x: number, y: number, r = WIPE) => {
    dab(mistCtx, x, y, r, 'destination-out', '0,0,0');
    if (breathing > 0) dab(breathCtx, x, y, r * 0.8, 'destination-out', '0,0,0');
  };

  const cloud = (c: CanvasRenderingContext2D, x: number, y: number, s: number) => {
    c.beginPath();
    for (const [dx, dy, r] of [
      [0, 0, 22],
      [26, -14, 28],
      [58, -5, 25],
      [82, 4, 18],
    ]) {
      c.moveTo(x + (dx + r) * s, y + dy * s);
      c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
    }
    c.rect(x, y, 82 * s, 22 * s);
    c.fill();
  };

  const drawSky = (c: CanvasRenderingContext2D, s: Scene) => {
    const dark = 1 - s.light;
    const clear = 1 - clamp(s.cloud * 0.9 + s.fog);
    if (dark > 0.02 && clear > 0.05) {
      for (let i = 0; i < 46; i++) {
        const twinkle = 0.45 + 0.35 * Math.sin(clock / 900 + i * 2.1);
        c.fillStyle = `rgba(255,255,255,${(dark * clear * twinkle).toFixed(3)})`;
        const dot = i % 5 ? 1.5 : 2.4;
        c.fillRect((i * 137.5) % w, (i * 61.8) % (h * 0.8), dot, dot);
      }
    }
    const place = (p: number) => ({
      x: w * (0.72 + 0.2 * clamp(p)),
      y: h * 0.95 - Math.sin(clamp(p) * Math.PI) * h * 0.72,
    });
    const size = Math.min(1, w / 400);
    const veil = 1 - clamp(Math.max(s.rain * 0.8, s.snow * 0.8, s.fog * 0.8, (s.cloud - 0.5) * 1.7));
    if (s.light > 0.02) {
      const { x, y } = place(s.sun);
      for (const [r, a] of [
        [58, 0.14],
        [42, 0.2],
        [25, 1],
      ]) {
        c.fillStyle = `rgba(255,214,102,${(a * s.light * veil).toFixed(3)})`;
        c.beginPath();
        c.arc(x, y, r * size, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (dark > 0.02) {
      const { x, y } = place(s.moon);
      c.fillStyle = `rgba(240,243,252,${(clamp(1 - s.light * 4) * veil).toFixed(3)})`;
      // A crescent as one shape: nothing has to be punched out of the sky behind it.
      c.beginPath();
      c.arc(x, y, 19, -1.62, 2.457);
      c.arc(x - 9, y - 4, 17, 1.915, -1.078, true);
      c.fill();
    }
    if (s.cloud > 0.04) {
      const heavy = Math.max(s.rain, s.snow * 0.5, s.storm);
      const tone = Math.round(250 - heavy * 90 - dark * 120);
      const count = 2 + Math.round(s.cloud * 3);
      const wind = clock * (0.004 + Math.abs(s.drift) * 0.0005) * (s.drift < 0 ? -1 : 1);
      for (let i = 0; i < count; i++) {
        const span = w + 220;
        const x = ((((i * 173 + wind * (0.7 + (i % 3) * 0.25)) % span) + span) % span) - 130;
        c.fillStyle = `rgba(${tone},${tone + 4},${Math.min(255, Math.round(tone + 8 + dark * 32))},${(clamp(s.cloud * 1.1) * (0.8 - (i % 3) * 0.17)).toFixed(3)})`;
        cloud(c, x, h * (0.2 + (i % 3) * 0.16), 0.75 + (i % 2) * 0.35);
      }
    }
  };

  const drawFalling = (c: CanvasRenderingContext2D, s: Scene, dt: number) => {
    const lean = Math.max(-1.2, Math.min(1.2, s.drift * 0.022));
    if (s.rain > 0.02) {
      c.strokeStyle = `rgba(226,238,252,${(0.28 + s.rain * 0.3).toFixed(3)})`;
      c.lineWidth = 1.2;
      c.beginPath();
      const count = Math.round(rain.length * clamp(s.rain * 1.1));
      for (let i = 0; i < count; i++) {
        const q = rain[i];
        q[1] += q[2] * dt * 0.5;
        q[0] += q[2] * dt * 0.5 * lean;
        if (q[1] > h) {
          q[1] = -14;
          q[0] = Math.random() * w;
        }
        q[0] = (q[0] + w) % w;
        c.moveTo(q[0], q[1]);
        c.lineTo(q[0] + 13 * lean, q[1] + 13);
      }
      c.stroke();
    }
    if (s.snow > 0.02) {
      c.fillStyle = 'rgba(255,255,255,0.88)';
      const count = Math.round(flakes.length * clamp(s.snow * 1.2));
      for (let i = 0; i < count; i++) {
        const q = flakes[i];
        q[1] += dt * 0.018 * (0.6 + q[2] * 0.4);
        q[0] += dt * (lean * 0.03 + Math.sin(clock / 900 + q[3]) * 0.012);
        if (q[1] > h + 4) {
          q[1] = -4;
          q[0] = Math.random() * w;
        }
        q[0] = (q[0] + w) % w;
        c.beginPath();
        c.arc(q[0], q[1], q[2], 0, Math.PI * 2);
        c.fill();
      }
      if (edge.right > edge.left) {
        c.beginPath();
        c.moveTo(edge.left + 10, edge.y);
        const top = 9 * clamp(s.snow * 1.3);
        const width = edge.right - edge.left - 20;
        for (let i = 0; i <= 24; i++) {
          const f = i / 24;
          const hump = Math.min(1, Math.min(f, 1 - f) * 9);
          c.lineTo(edge.left + 10 + width * f, edge.y - top * hump * (0.75 + 0.25 * Math.sin(i * 1.7)));
        }
        c.lineTo(edge.right - 10, edge.y);
        c.fill();
      }
    }
  };

  const drawGlass = (c: CanvasRenderingContext2D, s: Scene, dt: number) => {
    if (s.mist > 0.02) {
      if (mistCtx && dt > 0 && (refog += dt) > REFOG_STEP_MS) {
        refog = 0;
        mistCtx.globalAlpha = 0.05;
        mistCtx.fillStyle = '#e8eef4';
        mistCtx.fillRect(0, 0, w, h);
        mistCtx.globalAlpha = 1;
      }
      c.globalAlpha = clamp(s.mist) * 0.72;
      c.drawImage(mist, 0, 0, w, h);
      c.globalAlpha = 1;
    }
    if (breathing > 0) {
      c.globalAlpha = 0.6 * Math.min(1, breathing / (BREATH_LAST_MS * 0.6));
      c.drawImage(breath, 0, 0, w, h);
      c.globalAlpha = 1;
      if (!finger) breathing -= dt;
      if (breathing <= 0) breathCtx?.clearRect(0, 0, w, h);
    }
    const wet = Math.max(s.rain, s.fog * 0.3);
    if (wet > 0.04) {
      const count = s.rain > 0.02 ? Math.round(drops.length * clamp(0.3 + s.rain * 0.7)) : 5;
      for (let i = 0; i < count; i++) {
        const q = drops[i];
        if (q.r < q.full) q.r += dt * 0.0005 * wet;
        else {
          q.y += dt * (0.02 + q.r * 0.011);
          q.x += Math.sin(q.y / 9) * 0.3 * Math.min(1, dt / 16);
          wipe(q.x, q.y, q.r + 2);
          if (q.y > h + 8) Object.assign(q, newDrop(false));
        }
        const show = clamp(wet * 2.5);
        c.fillStyle = `rgba(16,32,60,${(0.24 * show).toFixed(3)})`;
        c.beginPath();
        c.ellipse(q.x, q.y + q.r * 0.3, q.r, q.r * 1.25, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = `rgba(255,255,255,${(0.5 * show).toFixed(3)})`;
        c.beginPath();
        c.ellipse(q.x, q.y, q.r * 0.86, q.r * 1.05, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
    if (s.frost > 0.02) {
      const count = Math.round(ice.length * clamp(s.frost));
      c.strokeStyle = 'rgba(244,250,255,0.62)';
      c.lineWidth = 0.9;
      c.beginPath();
      for (let i = 0; i < count; i++) {
        c.moveTo(ice[i][0], ice[i][1]);
        c.lineTo(ice[i][2], ice[i][3]);
      }
      c.stroke();
    }
  };

  const draw = (dt: number) => {
    if (!ctx || !now || !w) return;
    ctx.clearRect(0, 0, w, h);
    drawSky(ctx, now);
    drawFalling(ctx, now, dt);
    if (flash > 0) {
      // One soft swell, never a flicker.
      ctx.fillStyle = `rgba(236,232,255,${(0.26 * Math.sin((1 - flash) * Math.PI)).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      flash = Math.max(0, flash - dt / 900);
    }
    drawGlass(ctx, now, dt);
  };

  const tick = (time: number) => {
    const real = Math.min(50, Math.max(0, time - last));
    last = time;
    const rest = time - awake > SKY_REST_MS;
    pace += ((rest ? 0 : 1) - pace) * Math.min(1, real / 500);
    if (now && target) now = mixScene(now, target, 1 - Math.exp(-real / (follow ? 80 : 420)));
    const dt = real * pace;
    clock += dt;
    if (finger && !finger.moved && time - finger.since > BREATH_HOLD_MS) {
      if (!finger.breathed) breathCtx?.clearRect(0, 0, w, h);
      finger.breathed = true;
      breathing = BREATH_LAST_MS;
      dab(breathCtx, finger.x, finger.y, Math.min(110, 30 + (time - finger.since - BREATH_HOLD_MS) * 0.09), 'source-over', '232,238,244');
    }
    if (now && now.storm > 0.6 && clock > nextFlash) {
      flash = 1;
      nextFlash = clock + 9_000 + Math.random() * 11_000;
    }
    draw(dt);
    if (rest && pace < 0.02) {
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  function wake() {
    awake = performance.now();
    if (still) return draw(0);
    if (frame) return;
    last = awake;
    frame = requestAnimationFrame(tick);
  }

  const at = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest('button'))) return;
    finger = { id: e.pointerId, ...at(e), since: e.timeStamp, moved: false, breathed: false };
  };
  const onMove = (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    const p = at(e);
    const distance = Math.hypot(p.x - finger.x, p.y - finger.y);
    if (!finger.moved && distance < 6) return;
    finger.moved = true;
    const steps = Math.max(1, Math.ceil(distance / 8));
    for (let i = 1; i <= steps; i++) wipe(finger.x + ((p.x - finger.x) * i) / steps, finger.y + ((p.y - finger.y) * i) / steps);
    finger.x = p.x;
    finger.y = p.y;
    if (still) draw(0);
  };
  const onUp = (e: PointerEvent) => {
    if (finger?.id === e.pointerId) finger = null;
  };
  const onMenu = (e: Event) => {
    if (finger) e.preventDefault();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  host.addEventListener('pointerdown', onDown);
  host.addEventListener('contextmenu', onMenu);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('pointerdown', wake, { capture: true, passive: true });
  window.addEventListener('keydown', wake, { capture: true, passive: true });

  return {
    show(scene, close = false) {
      const before = target;
      target = scene;
      follow = close;
      if (!now || still) now = scene;
      resize();
      // The clock moves the sun a little every minute. That alone must not wake a resting tablet.
      const changed = !before || (Object.keys(scene) as (keyof Scene)[]).some((k) => Math.abs(scene[k] - before[k]) > 0.02);
      if (changed) wake();
      else if (!frame) {
        now = scene;
        draw(0);
      }
    },
    ledge(y, left, right) {
      edge = { y, left, right };
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('contextmenu', onMenu);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('pointerdown', wake, { capture: true });
      window.removeEventListener('keydown', wake, { capture: true });
    },
  };
}
