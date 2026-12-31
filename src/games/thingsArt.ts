import type { ThingKind } from './logic/things';

export interface ThingPalette {
  stroke: string;
  highlight: string;
  shadow: string;
}

/**
 * Draws a charming, paper-cutout illustrated "Little Thing" centered at (0, 0) scaled to radius `r`.
 * Used identically on both the main collage canvas and the search list badges so visual matching is razor-sharp.
 */
export function drawThing(ctx: CanvasRenderingContext2D, kind: ThingKind, r: number, pal: ThingPalette) {
  ctx.save();
  const s = r / 10; // design space is [-10..10]
  ctx.scale(s, s);
  ctx.lineWidth = 1.05;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.stroke;

  switch (kind) {
    case 'apple': {
      ctx.fillStyle = '#ef4444';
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
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -3.5);
      ctx.quadraticCurveTo(0.8, -7, 2.2, -8);
      ctx.stroke();
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = 0.9;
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
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-7.2, 3.2);
      ctx.quadraticCurveTo(0.5, 9.6, 7.8, -3.2);
      ctx.quadraticCurveTo(8.4, -4.6, 6.8, -5.8);
      ctx.quadraticCurveTo(1.5, 2.8, -6.2, 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(7.1, -4.8, 1.1, 0, Math.PI * 2);
      ctx.arc(-6.9, 2.2, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'strawberry': {
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(0, 7.6);
      ctx.bezierCurveTo(-6.8, 4.6, -7.8, -2.6, -4.2, -4.8);
      ctx.quadraticCurveTo(0, -6.2, 4.2, -4.8);
      ctx.bezierCurveTo(7.8, -2.6, 6.8, 4.6, 0, 7.6);
      ctx.fill();
      ctx.stroke();
      // Seeds
      ctx.fillStyle = '#fef08a';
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
      ctx.fillStyle = '#22c55e';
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
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(-2.2, -6.5, 1.5, 2.8, -0.45, 0, Math.PI * 2);
      ctx.ellipse(0, -7.2, 1.4, 3.1, 0, 0, Math.PI * 2);
      ctx.ellipse(2.2, -6.5, 1.5, 2.8, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Orange cone
      ctx.fillStyle = '#f97316';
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
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-6, 0.5);
      ctx.lineTo(-4.4, 7.4);
      ctx.lineTo(4.4, 7.4);
      ctx.lineTo(6, 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Frosting swirl
      ctx.fillStyle = '#f472b6';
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
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -6.8, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'donut': {
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Pink icing
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(0, -0.3, 6.4, 0, Math.PI * 2);
      ctx.fill();
      // Sprinkles
      ctx.lineWidth = 1.2;
      const spr: [number, number, number, string][] = [
        [-4, -2, 0.5, '#fef08a'],
        [3.6, -2.8, -0.6, '#38bdf8'],
        [4.2, 1.8, 0.8, '#4ade80'],
        [-3.2, 3.5, -0.4, '#ffffff'],
        [0.4, -4.5, 0.2, '#ffffff'],
      ];
      for (const [x, y, ang, col] of spr) {
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(ang), y - Math.sin(ang));
        ctx.lineTo(x + Math.cos(ang), y + Math.sin(ang));
        ctx.stroke();
      }
      // Center hole
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = 1.05;
      ctx.fillStyle = pal.highlight;
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'icecream': {
      // Cone
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(-4.8, -0.5);
      ctx.lineTo(4.8, -0.5);
      ctx.lineTo(0, 8.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Scoops
      ctx.fillStyle = '#a78bfa';
      ctx.beginPath();
      ctx.arc(-2.6, -2.2, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.arc(2.6, -2.2, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(0, -5.2, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'duck': {
      // Yellow rubber ducky
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.ellipse(-0.6, 2.6, 6.4, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3.4, -3.2, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Beak
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(6.6, -3.6);
      ctx.lineTo(9.4, -2.4);
      ctx.lineTo(6.5, -1.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Wing & eye
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.ellipse(-1.4, 2.6, 3.2, 1.9, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(4.5, -3.9, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'fish': {
      // Tail
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-4.5, 0);
      ctx.lineTo(-8.8, -4.4);
      ctx.lineTo(-8.8, 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Body
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.ellipse(1.2, 0, 6.6, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Stripe
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0.4, 0, 4.2, -0.9, 0.9);
      ctx.stroke();
      // Eye
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(4.8, -1.2, 1.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(5.1, -1.2, 0.72, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'ladybug': {
      // Head
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -5.2, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Red shell
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(0, 1.4, 6.2, 6.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Center seam & spots
      ctx.beginPath();
      ctx.moveTo(0, -5.1);
      ctx.lineTo(0, 7.8);
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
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
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.ellipse(-4.5, -2.5, 4.4, 3.8, -0.35, 0, Math.PI * 2);
      ctx.ellipse(4.5, -2.5, 4.4, 3.8, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(-3.6, 3.4, 3.3, 3.0, 0.3, 0, Math.PI * 2);
      ctx.ellipse(3.6, 3.4, 3.3, 3.0, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-1.2, -5.4, 2.4, 11.2, 1.2);
      ctx.fill();
      break;
    }

    case 'leaf': {
      ctx.fillStyle = '#10b981';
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
      ctx.fillStyle = '#fb7185';
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 3.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'mushroom': {
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(-3.2, 0.5, 6.4, 7.2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 1.2, 7.4, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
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
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 5.8, Math.sin(a) * 5.8);
        ctx.lineTo(Math.cos(a) * 8.6, Math.sin(a) * 8.6);
        ctx.stroke();
      }
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = 1.05;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, 0, 5.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'moon': {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0.6, 0, 7.2, 0.35 * Math.PI, 1.65 * Math.PI, false);
      ctx.quadraticCurveTo(-2.6, 0, 0.6 + Math.cos(0.35 * Math.PI) * 7.2, Math.sin(0.35 * Math.PI) * 7.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'key': {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(-4.6, 0, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.highlight;
      ctx.beginPath();
      ctx.arc(-4.6, 0, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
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
      ctx.fillStyle = '#facc15';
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
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 2.2, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-4.2, 2.6, 1.0, 0, Math.PI * 2);
      ctx.arc(4.2, 2.6, 1.0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'boat': {
      // Sails
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -7.8);
      ctx.lineTo(6.4, 1.4);
      ctx.lineTo(0, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(-1, -5.8);
      ctx.lineTo(-5.8, 1.4);
      ctx.lineTo(-1, 1.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Hull
      ctx.fillStyle = '#2563eb';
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
      ctx.fillStyle = '#ef4444';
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
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.moveTo(-3.6, -3.6);
      ctx.lineTo(2.8, -3.6);
      ctx.lineTo(4.6, -1.0);
      ctx.lineTo(-5.2, -1.0);
      ctx.closePath();
      ctx.fill();
      // Wheels
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(-4.4, 4.4, 2.4, 0, Math.PI * 2);
      ctx.arc(4.4, 4.4, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(-4.4, 4.4, 0.9, 0, Math.PI * 2);
      ctx.arc(4.4, 4.4, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'rocket': {
      // Fins
      ctx.fillStyle = '#ef4444';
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
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(0, -8.5);
      ctx.quadraticCurveTo(5.2, -3, 3.8, 5.6);
      ctx.lineTo(-3.8, 5.6);
      ctx.quadraticCurveTo(-5.2, -3, 0, -8.5);
      ctx.fill();
      ctx.stroke();
      // Porthole
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -1.2, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Flame
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-2, 5.8);
      ctx.lineTo(2, 5.8);
      ctx.lineTo(0, 9.2);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'balloon': {
      ctx.beginPath();
      ctx.moveTo(0, 4.4);
      ctx.quadraticCurveTo(1.8, 6.8, -0.8, 9.2);
      ctx.stroke();
      ctx.fillStyle = '#ec4899';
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
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(0, 6.8);
      ctx.arc(-1.8, 6.8, 1.8, 0, Math.PI, false);
      ctx.stroke();
      ctx.fillStyle = '#6366f1';
      ctx.beginPath();
      ctx.arc(0, 0.6, 7.6, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a5b4fc';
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
      ctx.fillStyle = '#fbbf24';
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
      ctx.fillStyle = '#e11d48';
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
      ctx.lineWidth = 1.05;
      // Mug body
      ctx.fillStyle = '#14b8a6';
      ctx.beginPath();
      ctx.roundRect(-6.2, -4.2, 10.8, 10.6, [1.2, 1.2, 3.8, 3.8]);
      ctx.fill();
      ctx.stroke();
      // Coffee rim
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.ellipse(-0.8, -4.0, 5.2, 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'clock': {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0.6, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#ef4444';
      ctx.stroke();
      ctx.strokeStyle = pal.stroke;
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
      ctx.fillStyle = '#8b5cf6';
      ctx.beginPath();
      ctx.arc(0, 0, 7.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, 5.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = pal.highlight;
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
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.rect(-6.5, -2.2, 11.2, 4.4);
      ctx.fill();
      ctx.stroke();
      // Eraser
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.roundRect(-8.8, -2.2, 2.5, 4.4, [1.2, 0, 0, 1.2]);
      ctx.fill();
      ctx.stroke();
      // Tip
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.moveTo(4.7, -2.2);
      ctx.lineTo(8.8, 0);
      ctx.lineTo(4.7, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(7.1, -0.9);
      ctx.lineTo(8.8, 0);
      ctx.lineTo(7.1, 0.9);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'anchor': {
      ctx.strokeStyle = '#334155';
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

    case 'sock': {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-3.4, -7.6);
      ctx.lineTo(3.2, -7.6);
      ctx.lineTo(3.2, 0.6);
      ctx.quadraticCurveTo(7.8, 2.2, 7.6, 5);
      ctx.quadraticCurveTo(7.2, 7.6, 3.6, 7.6);
      ctx.lineTo(-0.8, 7.4);
      ctx.quadraticCurveTo(-3.8, 6.8, -3.4, 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-2.6, -4.6);
      ctx.lineTo(2.5, -4.6);
      ctx.moveTo(-2.6, -1.6);
      ctx.lineTo(2.5, -1.6);
      ctx.stroke();
      break;
    }

    case 'cactus': {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.roundRect(-7, -3.4, 3, 5.4, 1.5);
      ctx.roundRect(4, -5.2, 3, 6, 1.5);
      ctx.rect(-5, 0, 10, 2.2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-2.6, -8.4, 5.2, 13, 2.6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.moveTo(-4.4, 3.4);
      ctx.lineTo(4.4, 3.4);
      ctx.lineTo(3.2, 8.4);
      ctx.lineTo(-3.2, 8.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (const y of [-5.6, -2.8, 0]) {
        ctx.moveTo(-0.9, y);
        ctx.lineTo(-0.9, y + 1);
        ctx.moveTo(1, y + 1.2);
        ctx.lineTo(1, y + 2.2);
      }
      ctx.stroke();
      break;
    }

    case 'ghost': {
      ctx.fillStyle = '#ede9fe';
      ctx.beginPath();
      ctx.moveTo(-6, 7.4);
      ctx.lineTo(-6, -1.6);
      ctx.arc(0, -1.6, 6, Math.PI, 0);
      ctx.lineTo(6, 7.4);
      ctx.quadraticCurveTo(4.5, 4.6, 3, 7.2);
      ctx.quadraticCurveTo(1.5, 4.6, 0, 7.2);
      ctx.quadraticCurveTo(-1.5, 4.6, -3, 7.2);
      ctx.quadraticCurveTo(-4.5, 4.6, -6, 7.4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.stroke;
      ctx.beginPath();
      ctx.arc(-2.1, -1.8, 1.05, 0, Math.PI * 2);
      ctx.arc(2.1, -1.8, 1.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 1.3, 1, 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'cheese': {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(-8, 1);
      ctx.lineTo(3.6, -6);
      ctx.quadraticCurveTo(7.6, -4, 8, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.rect(-8, 1, 16, 5.8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ca8a04';
      for (const [cx, cy, cr] of [
        [-4.4, 4, 1.3],
        [0.8, 3.2, 1],
        [4.8, 4.6, 1.4],
        [2.6, -2.4, 1.1],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, cr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'die': {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.roundRect(-6.4, -6.4, 12.8, 12.8, 2.8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      for (const [dx, dy] of [
        [-3.2, -3.2],
        [3.2, -3.2],
        [0, 0],
        [-3.2, 3.2],
        [3.2, 3.2],
      ]) {
        ctx.beginPath();
        ctx.arc(dx, dy, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'bell': {
      ctx.fillStyle = '#ca8a04';
      ctx.beginPath();
      ctx.arc(0, 6.2, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(-7.4, 5);
      ctx.quadraticCurveTo(-4.8, 2.6, -4.8, -1.6);
      ctx.bezierCurveTo(-4.8, -9, 4.8, -9, 4.8, -1.6);
      ctx.quadraticCurveTo(4.8, 2.6, 7.4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -8, 1.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(-2.2, -2.4, 0.9, 2.6, 0.15, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'snail': {
      ctx.fillStyle = '#fcd9a8';
      ctx.beginPath();
      ctx.moveTo(-8.6, 6.4);
      ctx.lineTo(6.2, 6.4);
      ctx.quadraticCurveTo(8.8, 6, 8.2, 2);
      ctx.lineTo(8, -2);
      ctx.lineTo(5, -2);
      ctx.quadraticCurveTo(5.4, 3, 2, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(5.8, -2);
      ctx.lineTo(4.9, -5.4);
      ctx.moveTo(7.6, -2);
      ctx.lineTo(8.4, -5.2);
      ctx.stroke();
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.arc(-1.4, 0, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-1.4, 0.2, 3, 0.4, Math.PI * 1.75);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-1.2, 0.2, 1, 0, Math.PI * 1.4);
      ctx.stroke();
      break;
    }

    case 'gift': {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.rect(-6.2, -1.6, 12.4, 9);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-7.4, -4.6, 14.8, 3.6, 0.8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.rect(-1.4, -4.6, 2.8, 12);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-2.7, -6.4, 2.8, 1.5, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(2.7, -6.4, 2.8, 1.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }

    case 'bulb': {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-2.6, 3.4);
      ctx.quadraticCurveTo(-2.8, 1.4, -4.6, -0.4);
      ctx.arc(0, -3, 5.4, Math.PI * 0.84, Math.PI * 0.16);
      ctx.quadraticCurveTo(2.8, 1.4, 2.6, 3.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-1.6, 3);
      ctx.lineTo(-2, -2.4);
      ctx.lineTo(0, -0.8);
      ctx.lineTo(2, -2.4);
      ctx.lineTo(1.6, 3);
      ctx.stroke();
      ctx.strokeStyle = pal.stroke;
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.roundRect(-2.7, 3.4, 5.4, 4.6, 1.2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2.6, 5.6);
      ctx.lineTo(2.6, 5.2);
      ctx.stroke();
      break;
    }

    case 'cherry': {
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-3.6, 2);
      ctx.quadraticCurveTo(-2.4, -4, 2.2, -7.4);
      ctx.quadraticCurveTo(3.4, -2.6, 3.8, 3);
      ctx.stroke();
      ctx.strokeStyle = pal.stroke;
      ctx.lineWidth = 1.05;
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.ellipse(5, -6.6, 3, 1.5, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(-3.8, 4.2, 3.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(3.9, 5, 3.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(-5, 3, 0.9, 0, Math.PI * 2);
      ctx.arc(2.7, 3.8, 0.9, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  ctx.restore();
}

const SHIFT = [0, 130, 245];

/** Turns the colours of a drawn thing round the colour wheel; outlines, white and grey stay as they are. */
function shiftHue(ctx: CanvasRenderingContext2D, size: number, degrees: number) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const k = (1 - c) / 3;
  const q = Math.sqrt(1 / 3) * Math.sin(a);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    d[i] = r * (c + k) + g * (k - q) + b * (k + q);
    d[i + 1] = r * (k + q) + g * (c + k) + b * (k - q);
    d[i + 2] = r * (k - q) + g * (k + q) + b * (c + k);
  }
  ctx.putImageData(img, 0, 0);
}

/** A thing as a finished little picture, `size` pixels wide; it fills 20/24 of it, the rest is room for its shadow. */
export function thingSprite(kind: ThingKind, variant: number, size: number, pal: ThingPalette): HTMLCanvasElement {
  const draw = document.createElement('canvas');
  draw.width = draw.height = size;
  const ctx = draw.getContext('2d', { willReadFrequently: true });
  if (!ctx) return draw;
  ctx.translate(size / 2, size / 2);
  drawThing(ctx, kind, size / 2.4, pal);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (SHIFT[variant]) shiftHue(ctx, size, SHIFT[variant]);
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const o = out.getContext('2d');
  if (!o) return draw;
  o.shadowColor = pal.shadow;
  o.shadowBlur = size * 0.045;
  o.shadowOffsetY = size * 0.025;
  o.drawImage(draw, 0, 0);
  draw.width = draw.height = 0;
  return out;
}
