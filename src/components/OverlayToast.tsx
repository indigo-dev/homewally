import { type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../i18n';

export type ToastTone = 'ok' | 'info' | 'warn' | 'danger';

export interface OverlayToastProps {
  /** A modal dialog lives in the browser's top layer, above document.body. */
  portalTarget?: HTMLElement | null;
  /** The floating reminder stack already provides a layer and needs to reserve room above its other cards. */
  inReminderStack?: boolean;
  children: ReactNode;
  tone?: ToastTone;
  action?: ReactNode;
  onClose?: () => void;
}

const TONE_ICON: Record<ToastTone, string> = {
  ok: '✓',
  info: 'ℹ',
  warn: '⚠',
  danger: '!',
};

/**
 * Floating top-center feedback toast (like EventReminders).
 * Rendered via portal into document.body so it never shifts page layout and stays unaffected by transformed ancestors.
 */
export function OverlayToast({ children, tone = 'ok', action, onClose, portalTarget, inReminderStack }: OverlayToastProps) {
  const node = (
    <div className="app-toast-layer">
      <div className={`app-toast tone-${tone}`} role="status" aria-live="polite">
        <span className="app-toast-bar" aria-hidden />
        <span className="app-toast-icon" aria-hidden>
          {TONE_ICON[tone]}
        </span>
        <div className="app-toast-msg">{children}</div>
        {action && <div className="app-toast-action">{action}</div>}
        {onClose && (
          <button type="button" className="icon-btn app-toast-close" aria-label={t('common.close')} onClick={onClose}>
            ✕
          </button>
        )}
      </div>
    </div>
  );
  return inReminderStack || typeof document === 'undefined' ? node : createPortal(node, portalTarget ?? document.body);
}
