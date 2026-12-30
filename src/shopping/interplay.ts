import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { bump, calm, FLIGHT_MS, lift } from '../lib/flight';
import { departmentAt } from './layout';

/** frames to wait until a new item shows up on the list */
const WAIT_FRAMES = 20;

const groupsIn = (el: HTMLElement | null) => [...(el?.querySelectorAll<HTMLElement>('[data-dept]') ?? [])];

/** Scrolls `el` into view inside `box` only as far as needed. Returns the way the content moves up. */
function reveal(box: HTMLElement, el: HTMLElement): number {
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const edge = 14;
  let way = 0;
  if (r.top < b.top + edge || r.height > b.height - 2 * edge) way = r.top - b.top - edge;
  else if (r.bottom > b.bottom - edge) way = r.bottom - b.bottom + edge;
  const to = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, box.scrollTop + way));
  way = to - box.scrollTop;
  if (Math.abs(way) < 1) return 0;
  box.scrollTo({ top: to, behavior: calm() ? 'instant' : 'smooth' });
  return way;
}

function createInterplay() {
  let list: HTMLElement | null = null;
  let pantry: HTMLElement | null = null;
  let tab: HTMLElement | null = null;
  let here: string | null = null;
  /** the pantry moves by itself towards a chosen shelf */
  let jumping = false;

  const shelf = (box: HTMLElement | null, dept: string | null) => groupsIn(box).find((el) => el.dataset.dept === dept);

  const mark = () => {
    for (const el of groupsIn(list)) el.toggleAttribute('data-here', el.dataset.dept === here);
  };

  const go = (dept: string | null) => {
    if (dept === here) return;
    here = dept;
    mark();
    const el = shelf(list, dept);
    if (list && el) reveal(list, el);
  };

  const read = () => {
    const box = pantry;
    if (jumping || !box?.clientHeight) return;
    const top = box.getBoundingClientRect().top - box.scrollTop;
    const tops = groupsIn(box).map((el) => ({ id: el.dataset.dept!, top: el.getBoundingClientRect().top - top }));
    go(departmentAt(tops, box.scrollTop, box.clientHeight, box.scrollHeight));
  };

  /** where everything on the list was after its last change, independent of scrolling */
  let places = new Map<string, { x: number; y: number }>();
  let width = 0;

  return {
    mark,
    read,

    attach(els: { list: HTMLElement | null; pantry: HTMLElement | null; tab: HTMLElement | null }) {
      ({ list, pantry, tab } = els);
      const box = pantry;
      if (!box) return;
      let frame = 0;
      const onScroll = () => {
        frame ||= requestAnimationFrame(() => {
          frame = 0;
          read();
        });
      };
      const byHand = () => {
        jumping = false;
      };
      // Its filters and search count as a hand on the pantry, too.
      const pane = box.closest<HTMLElement>('.shop-pantry') ?? box;
      const hands = ['pointerdown', 'wheel', 'keydown'] as const;
      box.addEventListener('scroll', onScroll, { passive: true });
      hands.forEach((name) => pane.addEventListener(name, byHand, { passive: true }));
      return () => {
        cancelAnimationFrame(frame);
        box.removeEventListener('scroll', onScroll);
        hands.forEach((name) => pane.removeEventListener(name, byHand));
      };
    },

    /** Moves the pantry to a shelf, also if a filter that hid it was lifted just now. */
    toShelf(dept: string) {
      jumping = true;
      go(dept);
      requestAnimationFrame(() => {
        const el = shelf(pantry, dept);
        if (!pantry || !el) return;
        const top = pantry.scrollTop + el.getBoundingClientRect().top - pantry.getBoundingClientRect().top - 8;
        pantry.scrollTo({ top, behavior: calm() ? 'instant' : 'smooth' });
      });
    },

    /** After an item left or joined, the others slide to their new places instead of jumping. */
    settle() {
      const before = places;
      const sameWidth = width === list?.offsetWidth;
      places = new Map();
      width = list?.offsetWidth ?? 0;
      if (!list || !width) return;
      const still = calm() || !sameWidth;
      for (const el of list.querySelectorAll<HTMLElement>('[data-item], [data-dept] > .shop-group-head')) {
        const id = el.dataset.item ?? `dept:${el.parentElement!.dataset.dept}`;
        const now = { x: el.offsetLeft, y: el.offsetTop };
        places.set(id, now);
        const old = before.get(id);
        if (still || !old || (old.x === now.x && old.y === now.y)) continue;
        el.animate([{ translate: `${old.x - now.x}px ${old.y - now.y}px` }, { translate: '0 0' }], {
          duration: 280,
          easing: 'cubic-bezier(0.3, 0.9, 0.3, 1)',
        });
      }
    },

    /** A checked item drops into the cart in the head of the list. */
    drop(tile: HTMLElement) {
      const symbol = tile.querySelector<HTMLElement>('.shop-emoji');
      const from = symbol?.getBoundingClientRect();
      if (!symbol || !from || calm()) return;
      const pane = tile.closest('.shop-list');
      // The cart only appears with the first item.
      requestAnimationFrame(() => {
        const cart = pane?.querySelector<HTMLElement>('.shop-cart');
        if (!cart) return;
        lift(symbol, from)((cart.querySelector('.shop-cart-icon') ?? cart).getBoundingClientRect(), { scale: 0.55, delay: 120 });
        bump(cart, 120 + FLIGHT_MS);
      });
    },

    /** Shows where an item landed: it travels from the tapped tile to its place, or to the list tab on a phone. */
    send(itemId: string, tile?: HTMLElement) {
      const symbol = tile?.querySelector<HTMLElement>('.shop-emoji');
      const from = symbol?.getBoundingClientRect();
      let left = WAIT_FRAMES;
      const start = () => {
        const box = list;
        const onList = !!box?.offsetParent;
        const target = onList ? box.querySelector<HTMLElement>(`[data-item="${CSS.escape(itemId)}"]`) : tab;
        if (!target) {
          if (left-- > 0) requestAnimationFrame(start);
          return;
        }
        const way = onList ? reveal(box, target) : 0;
        if (calm()) return;
        const end = target.querySelector<HTMLElement>('.shop-emoji') ?? target;
        const to = end.getBoundingClientRect();
        let delay = 0;
        if (symbol && from) {
          lift(symbol, from)(to, { scale: onList ? to.height / from.height : 0.6, way });
          delay = FLIGHT_MS;
          if (onList) end.animate([{ opacity: 0 }, { opacity: 0 }], { duration: FLIGHT_MS });
        }
        bump(target, delay);
      };
      requestAnimationFrame(start);
    },
  };
}

/**
 * List and pantry show the same departments. The pantry leads: its scrolling marks the department on the list, and a
 * tapped item travels to its place there. Tapping a department on the list moves the pantry to that shelf.
 * Works on the elements directly, so that scrolling renders nothing.
 */
export function useShopInterplay(
  list: RefObject<HTMLElement | null>,
  pantry: RefObject<HTMLElement | null>,
  tab: RefObject<HTMLElement | null>,
  groups: unknown,
  shelves: unknown,
  density: unknown,
) {
  const [play] = useState(createInterplay);
  useEffect(() => play.attach({ list: list.current, pantry: pantry.current, tab: tab.current }), [play, list, pantry, tab]);
  // Groups come and go with the items on the list.
  useLayoutEffect(() => play.mark(), [play, groups]);
  useLayoutEffect(() => play.settle(), [play, groups, density]);
  // A filter or search changes what is in front without any scrolling.
  useEffect(() => play.read(), [play, shelves]);
  return play;
}
