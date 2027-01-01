import { SILHOUETTE_POLYGONS, THINGS_H, THINGS_HALF, THINGS_W, insideSilhouette, type SilhouetteId, type ThingKind } from './logic/things';

/** One colour in three steps. Every thing keeps to a single family, so the eye can sort the picture by colour. */
interface Tone {
  main: string;
  light: string;
  dark: string;
}
const RED: Tone = { main: '#e5534f', light: '#ffdcd6', dark: '#9c2a2c' };
const PINK: Tone = { main: '#f283b6', light: '#ffe4f0', dark: '#a83a73' };
const ORANGE: Tone = { main: '#f28a3c', light: '#ffe6cc', dark: '#a14c10' };
const YELLOW: Tone = { main: '#f6c934', light: '#fff3c4', dark: '#946400' };
const GREEN: Tone = { main: '#45b06c', light: '#d8f4e0', dark: '#1c663a' };
const BLUE: Tone = { main: '#4a95e2', light: '#d8ebff', dark: '#1d5290' };
const VIOLET: Tone = { main: '#9673e8', light: '#e9e0ff', dark: '#5336a0' };

const TONES: Record<ThingKind, Tone> = {
  apple: RED,
  strawberry: RED,
  ladybug: RED,
  car: RED,
  mushroom: RED,
  heart: PINK,
  flower: PINK,
  cupcake: PINK,
  balloon: PINK,
  carrot: ORANGE,
  donut: ORANGE,
  fish: ORANGE,
  key: ORANGE,
  banana: YELLOW,
  duck: YELLOW,
  sun: YELLOW,
  moon: YELLOW,
  star: YELLOW,
  leaf: GREEN,
  pencil: GREEN,
  clock: GREEN,
  cup: GREEN,
  boat: BLUE,
  rocket: BLUE,
  anchor: BLUE,
  umbrella: BLUE,
  butterfly: VIOLET,
  button: VIOLET,
  icecream: VIOLET,
  crown: VIOLET,
};
/** the fine edge, in the thing's own dark tone */
const EDGE = 0.6;

/**
 * Draws a charming, paper-cutout illustrated "Little Thing" centered at (0, 0) scaled to radius `r`.
 * Used identically on both the main collage canvas and the search list badges so visual matching is razor-sharp.
 */
export function drawThing(ctx: CanvasRenderingContext2D, kind: ThingKind, r: number) {
  const tone = TONES[kind];
  ctx.save();
  const s = r / 10; // design space is [-10..10]
  ctx.scale(s, s);
  ctx.lineWidth = EDGE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = tone.dark;

  switch (kind) {
    case 'apple': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(-2.4, 1.4, 5.1, 0, Math.PI * 2);
      ctx.arc(2.4, 1.4, 5.1, 0, Math.PI * 2);
      ctx.fill();
      // Outline silhouette
      ctx.beginPath();
      ctx.moveTo(0, -3.5);
      ctx.bezierCurveTo(-5.5, -5.8, -8.5, 0.5, -6.4, 5.2);
      ctx.bezierCurveTo(-4.8, 8.2, -1.2, 7.6, 0, 6.4);
      ctx.bezierCurveTo(1.2, 7.6, 4.8, 8.2, 6.4, 5.2);
      ctx.bezierCurveTo(8.5, 0.5, 5.5, -5.8, 0, -3.5);
      ctx.fill();
      ctx.stroke();
      // Stem & leaf
      ctx.strokeStyle = tone.dark;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -3.5);
      ctx.quadraticCurveTo(0.8, -7, 2.2, -8);
      ctx.stroke();
      ctx.fillStyle = tone.dark;
      ctx.strokeStyle = tone.dark;
      ctx.lineWidth = EDGE;
      ctx.beginPath();
      ctx.ellipse(-2.5, -6.2, 2.8, 1.4, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Shine
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(-3.4, -0.4, 1.3, 2.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'banana': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(-7.2, 3.2);
      ctx.quadraticCurveTo(0.5, 9.6, 7.8, -3.2);
      ctx.quadraticCurveTo(8.4, -4.6, 6.8, -5.8);
      ctx.quadraticCurveTo(1.5, 2.8, -6.2, 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.arc(7.1, -4.8, 1.1, 0, Math.PI * 2);
      ctx.arc(-6.9, 2.2, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'strawberry': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(0, 7.6);
      ctx.bezierCurveTo(-6.8, 4.6, -7.8, -2.6, -4.2, -4.8);
      ctx.quadraticCurveTo(0, -6.2, 4.2, -4.8);
      ctx.bezierCurveTo(7.8, -2.6, 6.8, 4.6, 0, 7.6);
      ctx.fill();
      ctx.stroke();
      // Seeds
      ctx.fillStyle = tone.light;
      for (const [sx, sy] of [
        [-2.8, -1.2],
        [0, -1.6],
        [2.8, -1.2],
        [-1.8, 2],
        [1.8, 2],
        [0, 4.5],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
      // Green crown
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.moveTo(-4.8, -4.5);
      ctx.lineTo(-1.8, -6.5);
      ctx.lineTo(0, -4.4);
      ctx.lineTo(1.8, -6.5);
      ctx.lineTo(4.8, -4.5);
      ctx.lineTo(0, -3.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'carrot': {
      // Leafy top
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.ellipse(-2.2, -6.5, 1.5, 2.8, -0.45, 0, Math.PI * 2);
      ctx.moveTo(1.4, -7.2);
      ctx.ellipse(0, -7.2, 1.4, 3.1, 0, 0, Math.PI * 2);
      ctx.moveTo(3.55, -5.85);
      ctx.ellipse(2.2, -6.5, 1.5, 2.8, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Orange cone
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(-4.4, -4);
      ctx.quadraticCurveTo(0, -5.5, 4.4, -4);
      ctx.lineTo(0.8, 7.8);
      ctx.quadraticCurveTo(0, 8.6, -0.8, 7.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Stripes
      ctx.beginPath();
      ctx.moveTo(-2.4, -1);
      ctx.lineTo(1.2, -1);
      ctx.moveTo(-1.4, 2.2);
      ctx.lineTo(1.6, 2.2);
      ctx.stroke();
      break;
    }

    case 'cupcake': {
      // Liner
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(-6, 0.5);
      ctx.lineTo(-4.4, 7.4);
      ctx.lineTo(4.4, 7.4);
      ctx.lineTo(6, 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Frosting swirl
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(-3.5, -0.6, 3.3, 0, Math.PI * 2);
      ctx.arc(3.5, -0.6, 3.3, 0, Math.PI * 2);
      ctx.arc(0, -3.2, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6.6, 0.5);
      ctx.quadraticCurveTo(-7.2, -4.4, 0, -6.8);
      ctx.quadraticCurveTo(7.2, -4.4, 6.6, 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cherry on top
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(0, -6.8, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'donut': {
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pink icing
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(0, -0.3, 6.4, 0, Math.PI * 2);
      ctx.fill();
      // Sprinkles
      ctx.lineWidth = 1.2;
      const spr: [number, number, number, string][] = [
        [-4, -2, 0.5, tone.light],
        [3.6, -2.8, -0.6, tone.light],
        [4.2, 1.8, 0.8, tone.light],
        [-3.2, 3.5, -0.4, tone.light],
        [0.4, -4.5, 0.2, tone.light],
      ];
      for (const [x, y, ang, col] of spr) {
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(ang), y - Math.sin(ang));
        ctx.lineTo(x + Math.cos(ang), y + Math.sin(ang));
        ctx.stroke();
      }
      // Center hole
      ctx.strokeStyle = tone.dark;
      ctx.lineWidth = EDGE;
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'icecream': {
      // Cone
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(-4.8, -0.5);
      ctx.lineTo(4.8, -0.5);
      ctx.lineTo(0, 8.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Scoops
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(-2.6, -2.2, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(2.6, -2.2, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(0, -5.2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'duck': {
      // Yellow rubber ducky
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.ellipse(-0.6, 2.6, 6.4, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3.4, -3.2, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Beak
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.moveTo(6.6, -3.6);
      ctx.lineTo(9.4, -2.4);
      ctx.lineTo(6.5, -1.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Wing & eye
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.ellipse(-1.4, 2.6, 3.2, 1.9, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.arc(4.5, -3.9, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'fish': {
      // Tail
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(-4.5, 0);
      ctx.lineTo(-8.8, -4.4);
      ctx.lineTo(-8.8, 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Body
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.ellipse(1.2, 0, 6.6, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Stripe
      ctx.strokeStyle = tone.light;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0.4, 0, 4.2, -0.9, 0.9);
      ctx.stroke();
      // Eye
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(4.8, -1.2, 1.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.arc(5.1, -1.2, 0.72, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'ladybug': {
      // Head
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.arc(0, -5.2, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Red shell
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.ellipse(0, 1.4, 6.2, 6.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Center seam & spots
      ctx.beginPath();
      ctx.moveTo(0, -5.1);
      ctx.lineTo(0, 7.8);
      ctx.stroke();
      ctx.fillStyle = tone.dark;
      for (const [sx, sy] of [
        [-2.8, -0.5],
        [2.8, -0.5],
        [-3.1, 3.4],
        [3.1, 3.4],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'butterfly': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.ellipse(-4.5, -2.5, 4.4, 3.8, -0.35, 0, Math.PI * 2);
      ctx.moveTo(8.63, -0.99);
      ctx.ellipse(4.5, -2.5, 4.4, 3.8, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.ellipse(-3.6, 3.4, 3.3, 3.0, 0.3, 0, Math.PI * 2);
      ctx.moveTo(6.75, 2.42);
      ctx.ellipse(3.6, 3.4, 3.3, 3.0, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.roundRect(-1.2, -5.4, 2.4, 11.2, 1.2);
      ctx.fill();
      break;
    }

    case 'leaf': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(-6.8, 6.2);
      ctx.bezierCurveTo(-7.2, -3.5, 1.5, -8.2, 7.4, -6.4);
      ctx.bezierCurveTo(6.5, 2.8, 1.8, 7.8, -6.8, 6.2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7.5, 7.2);
      ctx.lineTo(4.2, -3.6);
      ctx.stroke();
      break;
    }

    case 'flower': {
      ctx.fillStyle = tone.main;
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'mushroom': {
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.roundRect(-3.2, 0.5, 6.4, 7.2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(0, 1.2, 7.4, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.light;
      for (const [sx, sy, sr] of [
        [-3.4, -2, 1.3],
        [0.4, -3.6, 1.45],
        [3.8, -1.6, 1.15],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'sun': {
      ctx.strokeStyle = tone.main;
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 5.8, Math.sin(a) * 5.8);
        ctx.lineTo(Math.cos(a) * 8.6, Math.sin(a) * 8.6);
        ctx.stroke();
      }
      ctx.strokeStyle = tone.dark;
      ctx.lineWidth = EDGE;
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(0, 0, 5.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'moon': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(0.6, 0, 7.2, 0.35 * Math.PI, 1.65 * Math.PI, false);
      ctx.quadraticCurveTo(-2.6, 0, 0.6 + Math.cos(0.35 * Math.PI) * 7.2, Math.sin(0.35 * Math.PI) * 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'key': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(-4.6, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(-4.6, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.roundRect(-1, -1.3, 9.2, 2.6, 1);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(3.2, 1.2, 1.8, 3);
      ctx.strokeRect(3.2, 1.2, 1.8, 3);
      ctx.fillRect(6, 1.2, 1.8, 3.8);
      ctx.strokeRect(6, 1.2, 1.8, 3.8);
      break;
    }

    case 'crown': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(-7.2, 5.2);
      ctx.lineTo(-8.2, -3.5);
      ctx.lineTo(-3.4, 0.8);
      ctx.lineTo(0, -6.2);
      ctx.lineTo(3.4, 0.8);
      ctx.lineTo(8.2, -3.5);
      ctx.lineTo(7.2, 5.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(0, 2.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(-4.2, 2.6, 1.0, 0, Math.PI * 2);
      ctx.arc(4.2, 2.6, 1.0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'boat': {
      // Sails
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(0, -7.8);
      ctx.lineTo(6.4, 1.4);
      ctx.lineTo(0, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(-1, -5.8);
      ctx.lineTo(-5.8, 1.4);
      ctx.lineTo(-1, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Hull
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(-7.8, 2.4);
      ctx.lineTo(7.8, 2.4);
      ctx.lineTo(5.2, 7.2);
      ctx.lineTo(-5.2, 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'car': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(-8, 3.6);
      ctx.lineTo(-7.6, -0.8);
      ctx.lineTo(-4.4, -4.8);
      ctx.lineTo(3.4, -4.8);
      ctx.lineTo(6.4, -0.8);
      ctx.lineTo(8.2, -0.4);
      ctx.lineTo(8.2, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Windows
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(-3.6, -3.6);
      ctx.lineTo(2.8, -3.6);
      ctx.lineTo(4.6, -1.0);
      ctx.lineTo(-5.2, -1.0);
      ctx.closePath();
      ctx.fill();
      // Wheels
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.arc(-4.4, 4.4, 2.4, 0, Math.PI * 2);
      ctx.arc(4.4, 4.4, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(-4.4, 4.4, 0.9, 0, Math.PI * 2);
      ctx.arc(4.4, 4.4, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'rocket': {
      // Fins
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.moveTo(-3.4, 2.4);
      ctx.lineTo(-7.2, 6.8);
      ctx.lineTo(-3.2, 6);
      ctx.closePath();
      ctx.moveTo(3.4, 2.4);
      ctx.lineTo(7.2, 6.8);
      ctx.lineTo(3.2, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Body
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.quadraticCurveTo(5.2, -3, 3.8, 5.6);
      ctx.lineTo(-3.8, 5.6);
      ctx.quadraticCurveTo(-5.2, -3, 0, -8.5);
      ctx.fill();
      ctx.stroke();
      // Porthole
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(0, -1.2, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Flame
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(-2, 5.8);
      ctx.lineTo(2, 5.8);
      ctx.lineTo(0, 9.2);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'balloon': {
      // string in the main tone, so it also shows on a dark picture
      ctx.strokeStyle = tone.main;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 4.4);
      ctx.quadraticCurveTo(1.8, 6.8, -0.8, 9.2);
      ctx.stroke();
      ctx.strokeStyle = tone.dark;
      ctx.lineWidth = EDGE;
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.ellipse(0, -1.8, 5.8, 6.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(-2.1, -4.2, 1.3, 2.4, -0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'umbrella': {
      ctx.strokeStyle = tone.main;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(0, 6.8);
      ctx.arc(-1.8, 6.8, 1.8, 0, Math.PI, false);
      ctx.stroke();
      ctx.strokeStyle = tone.dark;
      ctx.lineWidth = EDGE;
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(0, 0.6, 7.6, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(-2.6, 0.6);
      ctx.lineTo(2.6, 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'star': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? 8.2 : 3.6;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'heart': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.moveTo(0, 7.2);
      ctx.bezierCurveTo(-8.5, 2.2, -9.2, -5.8, -4.0, -6.6);
      ctx.bezierCurveTo(-1.4, -7.0, 0, -4.6, 0, -3.4);
      ctx.bezierCurveTo(0, -4.6, 1.4, -7.0, 4.0, -6.6);
      ctx.bezierCurveTo(9.2, -5.8, 8.5, 2.2, 0, 7.2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'cup': {
      // Handle
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(4.8, 1.0, 2.8, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.lineWidth = EDGE;
      // Mug body
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.roundRect(-6.2, -4.2, 10.8, 10.6, [1.2, 1.2, 3.8, 3.8]);
      ctx.fill();
      ctx.stroke();
      // Coffee rim
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.ellipse(-0.8, -4.0, 5.2, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'clock': {
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.arc(0, 0.6, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = tone.main;
      ctx.stroke();
      ctx.strokeStyle = tone.dark;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 0.6);
      ctx.lineTo(0, -3.8);
      ctx.moveTo(0, 0.6);
      ctx.lineTo(3.4, 2.0);
      ctx.stroke();
      break;
    }

    case 'button': {
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.arc(0, 0, 7.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = tone.light;
      for (const [bx, by] of [
        [-1.8, -1.8],
        [1.8, -1.8],
        [-1.8, 1.8],
        [1.8, 1.8],
      ]) {
        ctx.beginPath();
        ctx.arc(bx, by, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'pencil': {
      ctx.rotate(-0.65);
      // Yellow shaft
      ctx.fillStyle = tone.main;
      ctx.beginPath();
      ctx.rect(-6.5, -2.2, 11.2, 4.4);
      ctx.fill();
      ctx.stroke();
      // Eraser
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.roundRect(-8.8, -2.2, 2.5, 4.4, [1.2, 0, 0, 1.2]);
      ctx.fill();
      ctx.stroke();
      // Tip
      ctx.fillStyle = tone.light;
      ctx.beginPath();
      ctx.moveTo(4.7, -2.2);
      ctx.lineTo(8.8, 0);
      ctx.lineTo(4.7, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tone.dark;
      ctx.beginPath();
      ctx.moveTo(7.1, -0.9);
      ctx.lineTo(8.8, 0);
      ctx.lineTo(7.1, 0.9);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'anchor': {
      ctx.strokeStyle = tone.main;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(0, -6.2, 2.0, 0, Math.PI * 2);
      ctx.moveTo(0, -4.2);
      ctx.lineTo(0, 7.0);
      ctx.moveTo(-4.4, -1.8);
      ctx.lineTo(4.4, -1.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 1.5, 5.8, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/** The big shape as smooth pieces, in units of the silhouette (-1..1). Same geometry as `insideSilhouette`. */
function silhouettePieces(shape: SilhouetteId): Path2D[] {
  const ellipse = (x: number, y: number, rx: number, ry: number) => {
    const p = new Path2D();
    p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    return p;
  };
  const polygon = (pts: readonly (readonly [number, number])[]) => {
    const p = new Path2D();
    pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    return p;
  };
  const polygons = (SILHOUETTE_POLYGONS[shape] ?? []).map(polygon);
  switch (shape) {
    case 'heart': {
      // no simple formula for the edge: look for it along rays from the middle
      const pts = Array.from({ length: 120 }, (_, i): [number, number] => {
        const a = (i / 120) * Math.PI * 2;
        let [near, far] = [0, 1.4];
        for (let k = 0; k < 14; k++) {
          const mid = (near + far) / 2;
          if (insideSilhouette('heart', Math.cos(a) * mid, Math.sin(a) * mid)) near = mid;
          else far = mid;
        }
        return [Math.cos(a) * near, Math.sin(a) * near];
      });
      return [polygon(pts)];
    }
    case 'cat':
      return [...polygons, ellipse(0, 0.1, 0.78, 0.72)];
    case 'rocket': {
      const hull = new Path2D();
      const cut = Math.asin(0.64 / 0.88);
      hull.ellipse(0, -0.02, 0.42, 0.88, 0, Math.PI - cut, cut);
      hull.closePath();
      return [...polygons, hull];
    }
    case 'butterfly':
      return [
        ellipse(-0.48, -0.3, 0.5, 0.48),
        ellipse(0.48, -0.3, 0.5, 0.48),
        ellipse(-0.36, 0.34, 0.4, 0.42),
        ellipse(0.36, 0.34, 0.4, 0.42),
        ellipse(0, 0, 0.14, 0.72),
      ];
    case 'tree':
      return [...polygons, ellipse(0, -0.44, 0.54, 0.44), ellipse(-0.38, -0.05, 0.46, 0.42), ellipse(0.38, -0.05, 0.46, 0.42)];
    case 'whale':
      return [...polygons, ellipse(-0.16, 0.08, 0.76, 0.56)];
    case 'owl':
      return [...polygons, ellipse(0, 0.14, 0.62, 0.68), ellipse(0, -0.38, 0.58, 0.42)];
    default:
      return polygons;
  }
}

const pieces = new Map<SilhouetteId, Path2D[]>();

/** The big shape the things lie on: one calm, opaque area with a soft margin around it. */
export function drawSilhouetteBackdrop(ctx: CanvasRenderingContext2D, shape: SilhouetteId, fill: string) {
  let paths = pieces.get(shape);
  if (!paths) pieces.set(shape, (paths = silhouettePieces(shape)));
  ctx.save();
  ctx.translate(THINGS_W / 2, THINGS_H / 2);
  ctx.scale(THINGS_HALF, THINGS_HALF);
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5 / THINGS_HALF;
  for (const p of paths) {
    ctx.fill(p);
    ctx.stroke(p);
  }
  ctx.restore();
}
