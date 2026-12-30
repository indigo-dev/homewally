/** Shared motion for the "Zusammenspiel" of two areas (DESIGN_SYSTEM.md §1): a symbol flies from one to the other. */

/** how long a symbol is on its way */
export const FLIGHT_MS = 480;

export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Flight {
  /** size on arrival, compared to the start */
  scale: number;
  /** the target's content moves up by this much meanwhile */
  way?: number;
  delay?: number;
}

/**
 * Takes a copy of a symbol as it is now, so that it can still fly after the original is gone.
 * The returned function sends it to its target in a small bow.
 */
export function lift(symbol: HTMLElement, from = symbol.getBoundingClientRect()): (to: DOMRect, flight: Flight) => void {
  const ghost = symbol.cloneNode(true) as HTMLElement;
  ghost.classList.add('flight-ghost');
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, {
    position: 'fixed',
    zIndex: '60',
    margin: '0',
    pointerEvents: 'none',
    lineHeight: '1',
    left: `${from.left}px`,
    top: `${from.top}px`,
    fontSize: getComputedStyle(symbol).fontSize,
  });
  return (to, { scale, way = 0, delay = 0 }) => {
    document.body.append(ghost);
    const x = to.left + to.width / 2 - from.left - from.width / 2;
    const y = to.top - way + to.height / 2 - from.top - from.height / 2;
    const flight = ghost.animate(
      [
        { transform: 'none' },
        { transform: `translate(${x * 0.5}px, ${y * 0.5 - 48}px) scale(${(1 + scale) / 2 + 0.15})`, offset: 0.5 },
        { transform: `translate(${x}px, ${y}px) scale(${scale})` },
      ],
      { duration: FLIGHT_MS, delay, easing: 'cubic-bezier(0.4, 0.1, 0.4, 1)' },
    );
    flight.onfinish = flight.oncancel = () => ghost.remove();
  };
}

/** The target takes note of what just arrived. */
export const bump = (el: HTMLElement, delay: number) =>
  el.animate([{ scale: 1 }, { scale: 1.09 }, { scale: 1 }], { duration: 240, delay, easing: 'ease-out' });
