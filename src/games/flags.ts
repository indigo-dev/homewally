import { useContext, useMemo } from 'react';
import { useStore } from '../store';
import { boardValues, scopedRecords } from './leaderboard';
import { RoundContext } from './round';
import { useRecords } from './store';

export interface Flag {
  id: string;
  name: string;
  color: string;
  score: number;
}

/** How far the others got, in the same time span as the rail shows: little flags along the way. */
export function useFlags(board: string, player: string): Flag[] {
  const scope = useContext(RoundContext)?.scope ?? 'ever';
  const { members } = useStore();
  const records = useRecords();
  return useMemo(() => {
    const values = boardValues(
      scopedRecords(records, scope),
      board,
      members.map((m) => m.id),
    );
    return members.flatMap((m) => {
      const score = m.id === player ? undefined : values[m.id];
      return score ? [{ id: m.id, name: m.name, color: m.color, score }] : [];
    });
  }, [records, scope, members, board, player]);
}

/** A pole with a waving pennant and the name on it; `at` is its foot. */
export function drawFlag(
  ctx: CanvasRenderingContext2D,
  flag: Flag,
  at: { x: number; y: number },
  look: { time: number; font: string; size: number; won: boolean },
) {
  const { time, font, size, won } = look;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.font = `800 ${size}px ${font}`;
  const name = flag.name.length > 9 ? `${flag.name.slice(0, 8)}…` : flag.name;
  const w = ctx.measureText(name).width + size * 1.5;
  const h = size * 1.6;
  const top = -h * 1.9;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
  ctx.lineCap = 'round';
  ctx.lineWidth = size * 0.18;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, top - 0.6);
  ctx.stroke();
  // overtaken: the pennant drops to half-mast and calms down
  const y = won ? top * 0.62 : top;
  const wave = (won ? 0.12 : 0.3) * size * Math.sin(time * 5 + flag.score);
  ctx.globalAlpha = won ? 0.6 : 1;
  ctx.fillStyle = flag.color;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.quadraticCurveTo(w * 0.5, y + wave, w, y);
  ctx.lineTo(w - size * 0.5, y + h / 2);
  ctx.lineTo(w, y + h);
  ctx.quadraticCurveTo(w * 0.5, y + h + wave, 0, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = size * 0.2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.strokeText(name, size * 0.45, y + h / 2 + wave * 0.5);
  ctx.fillText(name, size * 0.45, y + h / 2 + wave * 0.5);
  ctx.restore();
}
