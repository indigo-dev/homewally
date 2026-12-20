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
  // a tap closes only if it also started on the layer (not a text selection dragged out of the content)
  const downOnLayer = useRef(false);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const requestClose = useCallback(() => {
    if (closeTimer.current !== undefined) return;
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
        onPointerDown={(e) => {
          downOnLayer.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          if (dismissible && downOnLayer.current && e.target === e.currentTarget) requestClose();
        }}
      >
        {children}
      </dialog>
    </ModalCloseCtx.Provider>
  );
}
