import { useState, type FormEvent } from 'react';
import { Modal } from '../components/Modal';
import { t } from '../i18n';
import { clampPull } from './disc';
import { deleteTimerFavorite, saveTimerFavorite } from './store';
import type { TimerFavorite } from './types';

const ICONS = ['⏱️', '🪟', '🍚', '🥔', '🍞', '🥦', '🍪', '☕', '🧺', '🧽', '🚿', '🪥', '🐶', '🌱', '🎮', '📚', '🎹', '🧘'];

/** Creates or changes an own quick start. */
export function FavoriteDialog({ favorite, onClose }: { favorite: TimerFavorite | null; onClose: () => void }) {
  const [label, setLabel] = useState(favorite?.label ?? '');
  const [icon, setIcon] = useState(favorite?.icon ?? ICONS[0]);
  const [minutes, setMinutes] = useState(favorite?.minutes ?? 10);
  const [problem, setProblem] = useState('');
  const title = favorite ? t('timer.ownEdit') : t('timer.ownAdd');
  const icons = ICONS.includes(icon) ? ICONS : [icon, ...ICONS];

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return setProblem(t('timer.ownNameMissing'));
    if (!saveTimerFavorite({ id: favorite?.id, label, icon, minutes })) return setProblem(t('timer.ownFull'));
    onClose();
  };
  return (
    <Modal label={title} onClose={onClose}>
      <form className="modal tm-own" onSubmit={save}>
        <h2>{title}</h2>
        <label className="tm-own-field">
          <span>{t('timer.ownName')}</span>
          <input
            type="text"
            maxLength={40}
            value={label}
            placeholder={t('timer.ownNameHint')}
            autoComplete="off"
            aria-describedby="tm-own-problem"
            onChange={(e) => {
              setLabel(e.target.value);
              setProblem('');
            }}
          />
        </label>
        <div className="tm-own-field">
          <span>{t('timer.ownMinutes')}</span>
          <div className="tm-own-min">
            <button type="button" className="btn" aria-label={t('timer.minusOne')} onClick={() => setMinutes((m) => clampPull(m - 1))}>
              −
            </button>
            <input
              type="number"
              min={1}
              max={180}
              value={minutes}
              aria-label={t('timer.ownMinutes')}
              onChange={(e) => setMinutes(clampPull(Math.round(Number(e.target.value)) || 1))}
            />
            <button type="button" className="btn" aria-label={t('timer.plusOne')} onClick={() => setMinutes((m) => clampPull(m + 1))}>
              +
            </button>
          </div>
        </div>
        <div className="tm-own-icons" role="group" aria-label={t('timer.ownIcon')}>
          {icons.map((x) => (
            <button
              key={x}
              type="button"
              className={x === icon ? 'on' : ''}
              aria-label={x}
              aria-pressed={x === icon}
              onClick={() => setIcon(x)}
            >
              {x}
            </button>
          ))}
        </div>
        <p id="tm-own-problem" className="tm-own-problem" aria-live="polite">
          {problem}
        </p>
        <div className="modal-actions">
          {favorite && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                deleteTimerFavorite(favorite.id);
                onClose();
              }}
            >
              {t('common.delete')}
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn primary">
            {t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
