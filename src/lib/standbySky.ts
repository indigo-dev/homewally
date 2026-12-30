/** Hour of the day → colours of the sky behind the clock, top and bottom. Fixed times, so Standby needs no weather. */
const STOPS: readonly [hour: number, top: string, bottom: string][] = [
  [0, '#05060c', '#0a0c16'],
  [4, '#05060c', '#0a0c16'],
  [5, '#0e1028', '#211a38'],
  [6.5, '#33264f', '#8a4a44'],
  [8, '#2a4d7a', '#8f5a44'],
  [10, '#1f5a94', '#35699a'],
  [13, '#1d5f9e', '#336a99'],
  [17, '#28507f', '#84583f'],
  [19, '#38295a', '#8a3f48'],
  [20.5, '#1a1b40', '#40274a'],
  [22, '#090b1a', '#101226'],
  [24, '#05060c', '#0a0c16'],
];

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
const mix = (a: string, b: string, f: number) =>
  `rgb(${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * f)).join(', ')})`;

/** Sky at a minute of the day, blended between the fixed times. */
export function standbySky(minuteOfDay: number): { top: string; bottom: string } {
  const h = (((minuteOfDay % 1440) + 1440) % 1440) / 60;
  const i = STOPS.findIndex(([hour]) => hour > h);
  const [from, topA, bottomA] = STOPS[i - 1];
  const [to, topB, bottomB] = STOPS[i];
  const f = (h - from) / (to - from);
  return { top: mix(topA, topB, f), bottom: mix(bottomA, bottomB, f) };
}
