import { createPortal } from 'react-dom';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const CLOSE_MS = 170;

const ModalCloseCtx = createContext<(() => void) | null>(null);

/** Returns a smooth animated close handler when called inside `<Modal>`, or falls back to `fallback`. */
export function useModalClose(fallback: () => void): () => void {
  return useContext(ModalCloseCtx) ?? fallback;
}

interface Props {
  /** Return true when an inner view handled the back action. */
  onBack?: () => boolean;
  onClose: () => void;
  /** class of the full-screen layer – it gives the dimmed backdrop and centres the content */
  layerClass?: string;
  /** accessible name of the dialog */
  label?: string;
  /** a tap next to the content closes the dialog (default); Escape always does */
  dismissible?: boolean;
  children: ReactNode;
}

/**
 * Modal dialog on a native `<dialog>` opened with `showModal()`: the browser puts it in the top layer,
 * makes the rest of the page inert, keeps the focus inside and gives it back when it closes.
 * The `<dialog>` itself is the full-screen layer; the content is its child.
 */
export interface SettingsStepHost {
  target: HTMLElement | null;
  registerBack: (handler: () => void) => () => void;
}
export const SettingsStepContext = createContext<SettingsStepHost | null>(null);

export function Modal(props: Props) {
  const host = useContext(SettingsStepContext);
  if (host) return host.target ? createPortal(<SettingsStep {...props} host={host} />, host.target) : null;
  return <NativeModal {...props} />;
}

// Nested settings actions replace the current surface within its native dialog.
// Leave the previous form mounted to preserve scroll, focus and unsaved state.
function SettingsStep({ host, children, label, onClose, onBack }: Props & { host: SettingsStepHost }) {
  const ref = useRef<HTMLDivElement>(null);
  const { registerBack, target } = host;
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = () => {
      if (!onBack?.()) onClose();
    };
  });
  useLayoutEffect(() => {
    const step = ref.current!;
    const dialog = step.closest('dialog')!;
    const page = dialog.querySelector<HTMLElement>('.settings')!;
    const original = dialog.getAttribute('aria-label');
    const unregister = registerBack(() => close.current());
    const focused = target?.ownerDocument.activeElement;
    const restore =
      page.contains(focused ?? null) && focused instanceof HTMLElement
        ? focused
        : target?.parentElement?.querySelector<HTMLElement>('[data-step-origin]');
    page.inert = true;
    if (label) dialog.setAttribute('aria-label', label);

    (
      step.querySelector<HTMLElement>('button[autofocus], .confirm-actions button, .wapp-manage-sheet-footer button:last-child') ?? step
    ).focus({ preventScroll: true });
    return () => {
      unregister();
      page.inert = false;
      if (original) dialog.setAttribute('aria-label', original);
      // Wait until React has removed the outgoing step and restored the page.
      queueMicrotask(() => {
        if (dialog.open && !page.inert && restore?.isConnected) restore.focus({ preventScroll: true });
      });
    };
  }, [registerBack, target, label]);
  return (
    <ModalCloseCtx.Provider value={onClose}>
      <div ref={ref} tabIndex={-1} className="settings-step">
        {children}
      </div>
    </ModalCloseCtx.Provider>
  );
}

function NativeModal({ onClose, onBack, layerClass = 'modal-backdrop', label, dismissible = true, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // A tap closes only if it started directly on the backdrop layer (not a text selection dragged out of the content).
  const downOnLayer = useRef<{ id: number; x: number; y: number; pointerType: string } | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const requestClose = useCallback(() => {
    if (closeTimer.current !== undefined) return;
    if (ref.current?.querySelector('.settings-step')) {
      onBack?.();
      return;
    }
    const active = document.activeElement;
    if (active instanceof HTMLElement && ref.current?.contains(active)) {
      active.blur();
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose();
      return;
    }
    setClosing(true);
    closeTimer.current = window.setTimeout(onClose, CLOSE_MS);
  }, [onClose, onBack]);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const preFocused =
      dialog.contains(document.activeElement) && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    if (preFocused && preFocused !== dialog) {
      preFocused.focus({ preventScroll: true });
    } else {
      const active = document.activeElement;
      const isTextControl =
        active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement;
      if (!isTextControl) dialog.focus({ preventScroll: true });
    }
    const viewport = window.visualViewport;
    const resize = () => {
      if (!viewport || viewport.scale !== 1) return;
      dialog.style.setProperty('--visible-height', viewport.height + 'px');
      dialog.style.setProperty('--visible-top', viewport.offsetTop + 'px');
    };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    return () => {
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
      dialog.close();
    };
  }, []);

  return (
    <ModalCloseCtx.Provider value={requestClose}>
      <dialog
        ref={ref}
        tabIndex={-1}
        className={`dialog-layer ${layerClass} ${closing ? 'closing' : ''}`}
        aria-label={label}
        onCancel={(e) => {
          // A portal dialog can bubble through a parent dialog in the React tree.
          if (e.target !== e.currentTarget) return;
          // Escape: animate out, then let React unmount the dialog
          e.preventDefault();
          if (onBack?.()) return;
          requestClose();
        }}
        onMouseDown={(e) => {
          // Avoid premature input blur / IME resize between pointerdown and pointerup when tapping the backdrop.
          if (dismissible && e.target === e.currentTarget) e.preventDefault();
        }}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget && (e.pointerType !== 'mouse' || e.button === 0)) {
            downOnLayer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pointerType: e.pointerType };
          } else {
            downOnLayer.current = null;
          }
        }}
        onPointerUp={(e) => {
          const down = downOnLayer.current;
          if (!down || down.id !== e.pointerId) return;
          downOnLayer.current = null;
          if (!dismissible) return;
          if (Math.hypot(e.clientX - down.x, e.clientY - down.y) >= 24) return;
          // On touch/pen, allow dismissal even if IME collapse shifted the dialog between pointerdown and pointerup.
          if (e.target === e.currentTarget || down.pointerType !== 'mouse') {
            requestClose();
          }
        }}
        onPointerCancel={() => {
          downOnLayer.current = null;
        }}
        onClick={(e) => {
          if (dismissible && downOnLayer.current && e.target === e.currentTarget) {
            downOnLayer.current = null;
            requestClose();
          }
        }}
      >
        {children}
      </dialog>
    </ModalCloseCtx.Provider>
  );
}
