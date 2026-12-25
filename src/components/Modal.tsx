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
export function Modal({ onClose, onBack, layerClass = 'modal-backdrop', label, dismissible = true, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // A tap closes only if it started directly on the backdrop layer (not a text selection dragged out of the content).
  const downOnLayer = useRef<{ id: number; x: number; y: number; pointerType: string } | null>(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const requestClose = useCallback(() => {
    if (closeTimer.current !== undefined) return;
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
  }, [onClose]);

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
    return () => dialog.close();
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
