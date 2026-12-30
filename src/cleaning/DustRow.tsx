import { useRef, type PointerEvent, type ReactNode } from 'react';
import { Avatar } from '../components/Avatar';
import { t } from '../i18n';
import type { CleaningTask } from '../lib/cleaning';
import type { Member } from '../types';
import { CleaningIcon } from './CleaningIcon';
import { drawDust, wipeDust } from './dust';
import { useDust } from './useDust';

/** From this much dust on there is something to wipe. */
const WIPE_FROM = 0.35;
const STRIPES = 20;
const ENOUGH = 13;
const SLOP = 8;

interface DustRowProps {
  task: CleaningTask;
  dust: number;
  /** changes with style and mode: the dust is drawn in the text colour */
  look: string;
  meta: ReactNode;
  member?: Member;
  /** nobody to choose from: no assignment */
  assignable: boolean;
  /** clean already, waiting for the next step or on its way */
  clean: boolean;
  /** asks who it was */
  people?: readonly Member[];
  doneToday: boolean;
  /** a small surprise lives in the dust */
  bunny: boolean;
  onOpen: () => void;
  onAssign: () => void;
  onDone: () => void;
  onWho: (id: string) => void;
  onCancel: () => void;
}

/** One chore as a surface that gathers dust. Wiping across it does the same as the check on the right. */
export function DustRow(props: DustRowProps) {
  const { task, dust, look, meta, member, assignable, clean, people, doneToday, bunny } = props;
  const canvas = useDust(dust, task.id, `${look}:${clean}`);
  const wipe = useRef<{ id: number; x: number; y: number; startX: number; active: boolean; stripes: Set<number> } | null>(null);

  const point = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top, width: box.width };
  };
  const down = (e: PointerEvent) => {
    if (clean || dust < WIPE_FROM || e.button !== 0 || !e.isPrimary || (e.target as HTMLElement).closest('[data-still]')) return;
    const { x, y } = point(e);
    wipe.current = { id: e.pointerId, x, y, startX: x, active: false, stripes: new Set() };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const w = wipe.current;
    if (!w || w.id !== e.pointerId || !canvas.current) return;
    const { x, y, width } = point(e);
    if (!w.active) {
      if (Math.abs(x - w.startX) < SLOP) return;
      // Only now: before that it may still become a tap on the title.
      w.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    wipeDust(canvas.current, w, { x, y });
    const steps = Math.max(1, Math.ceil(Math.abs(x - w.x) / 6));
    for (let i = 0; i <= steps; i++) {
      const at = Math.floor(((w.x + ((x - w.x) * i) / steps) / width) * STRIPES);
      if (at >= 0 && at < STRIPES) w.stripes.add(at);
    }
    w.x = x;
    w.y = y;
    if (w.stripes.size >= ENOUGH) {
      wipe.current = null;
      props.onDone();
    }
  };
  const up = () => {
    const w = wipe.current;
    wipe.current = null;
    if (w?.active && canvas.current) drawDust(canvas.current, dust, task.id);
  };

  return (
    <article
      className={`cl-row ${clean ? 'is-clean' : ''} ${dust >= WIPE_FROM ? 'wipeable' : ''}`}
      data-task={task.id}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {!clean && dust > 0 && <canvas ref={canvas} className="cl-dust" aria-hidden />}
      {clean && <span className="cl-shine" aria-hidden />}
      {people ? (
        <div className="cl-who" role="group" aria-label={t('cleaning.whoDidTitle')}>
          <strong>{t('cleaning.whoDidTitle')}</strong>
          <span className="cl-who-list">
            {people.map((m) => (
              <button key={m.id} type="button" className="cl-who-btn" onClick={() => props.onWho(m.id)}>
                <Avatar member={m} size={40} ring={false} />
                <span>{m.name}</span>
              </button>
            ))}
          </span>
          <button type="button" className="icon-btn" aria-label={t('common.cancel')} onClick={props.onCancel}>
            ✕
          </button>
        </div>
      ) : (
        <>
          <button type="button" className="cl-row-main" onClick={props.onOpen}>
            <span className="cl-row-ico" data-symbol>
              <CleaningIcon icon={task.icon} size={26} />
            </span>
            <span className="cl-row-text">
              <strong>{task.title}</strong>
              <small>{meta}</small>
            </span>
          </button>
          {bunny && <DustBunny />}
          {assignable && (
            <button
              type="button"
              data-still
              className={`cl-row-person ${member ? '' : 'open'}`}
              aria-label={member ? t('cleaning.assignedTo', { name: member.name }) : t('cleaning.assignOpen')}
              onClick={props.onAssign}
            >
              {member ? <Avatar member={member} size={36} ring={false} /> : <span aria-hidden>+</span>}
            </button>
          )}
          {!doneToday && (
            <button
              type="button"
              data-still
              className="cl-row-check"
              aria-label={t('dashboard.check', { name: task.title })}
              disabled={clean}
              onClick={props.onDone}
            >
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
                <path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          )}
        </>
      )}
    </article>
  );
}

/** A dust bunny blinks for a moment (DESIGN_SYSTEM.md §7 "Lebenszeichen"). */
function DustBunny() {
  return (
    <svg className="cl-bunny" viewBox="0 0 44 30" width="44" height="30" aria-hidden>
      <path
        d="M5 29c-3-4-2-9 2-10-2-6 4-10 8-8 1-6 9-8 12-3 5-3 11 1 9 7 5 1 6 9 2 14z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="1 2.6"
        strokeLinecap="round"
      />
      <g className="cl-bunny-eyes">
        <circle cx="17" cy="19" r="3.4" />
        <circle cx="27" cy="19" r="3.4" />
        <circle cx="18" cy="19.6" r="1.5" className="pupil" />
        <circle cx="28" cy="19.6" r="1.5" className="pupil" />
      </g>
    </svg>
  );
}
