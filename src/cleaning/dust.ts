/** Same specks for the same chore on every draw. */
function random(seed: string) {
  let n = 7;
  for (const c of seed) n = (n * 31 + c.charCodeAt(0)) % 2147483647;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

/** Draws dust in the text colour of the canvas, so it works on every style, light and dark. */
export function drawDust(canvas: HTMLCanvasElement, level: number, seed: string): void {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const g = canvas.getContext('2d');
  if (!g || level <= 0) return;
  g.scale(ratio, ratio);
  g.fillStyle = getComputedStyle(canvas).color;
  g.globalAlpha = 0.11 * level;
  g.fillRect(0, 0, width, height);
  const next = random(seed);
  const specks = Math.round(level * level * width * height * 0.016);
  for (let i = 0; i < specks; i++) {
    g.globalAlpha = 0.07 + next() * 0.2;
    const size = 0.5 + next() * 1.1;
    g.fillRect(next() * width, next() * height, size, size);
  }
  // A few lint threads once it has been lying around for a while.
  g.strokeStyle = g.fillStyle;
  g.lineWidth = 0.8;
  g.globalAlpha = 0.22;
  for (let i = 0; i < Math.floor(level * 7) - 2; i++) {
    const x = next() * width;
    const y = next() * height;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + next() * 12, y - next() * 10, x + 6 + next() * 10, y + next() * 6);
    g.stroke();
  }
}

export function wipeDust(canvas: HTMLCanvasElement, from: { x: number; y: number }, to: { x: number; y: number }): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.globalAlpha = 1;
  g.lineCap = 'round';
  g.lineWidth = canvas.clientHeight * 0.85;
  g.beginPath();
  g.moveTo(from.x, from.y);
  g.lineTo(to.x, to.y);
  g.stroke();
  g.restore();
}
