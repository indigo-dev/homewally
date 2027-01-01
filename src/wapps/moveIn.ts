const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
const frames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

const shown = (el: HTMLElement) => el.getClientRects().length > 0;

/** Where the Wapp lives from now on: its place in the rail, on a phone the Wapps button. */
function home(module: string) {
  const nav = [...document.querySelectorAll<HTMLElement>('button[data-module]')].find(
    (el) => el.dataset.module === module && !el.closest('dialog') && shown(el),
  );
  return nav ?? [...document.querySelectorAll<HTMLElement>('.phone-nav-wapps')].find(shown);
}

/**
 * The cover flies out of the store and lands as a symbol in the navigation.
 * The store steps aside meanwhile, so that the place is visible. Pure decoration: it never fails an installation.
 */
export async function moveIn(dialog: HTMLElement | null, cover: HTMLImageElement | null, module: string, onLand: () => void) {
  if (!dialog || !cover || !shown(cover) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onLand();
  await frames();
  const target = home(module);
  if (!target) return onLand();
  target.scrollIntoView({ block: 'center', inline: 'center' });
  const from = cover.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  const size = Math.min(44, to.width, to.height);
  const ghost = document.createElement('img');
  ghost.src = cover.src;
  ghost.alt = '';
  ghost.className = 'ws-ghost';
  Object.assign(ghost.style, { left: from.left + 'px', top: from.top + 'px', width: from.width + 'px', height: from.height + 'px' });
  dialog.append(ghost);
  dialog.classList.add('ws-moving');
  try {
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const scale = size / from.height;
    const flight = ghost.animate(
      [
        { transform: 'none', opacity: 1, clipPath: 'inset(0 0 round 22px)' },
        { transform: 'translateY(-14px) scale(1.04)', opacity: 1, clipPath: 'inset(0 16.6% round 48px)', offset: 0.22 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 1, clipPath: 'inset(0 16.6% round 64px)', offset: 0.94 },
        { transform: `translate(${dx}px, ${dy}px) scale(${scale * 0.7})`, opacity: 0, clipPath: 'inset(0 16.6% round 64px)' },
      ],
      { duration: 1000, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'forwards' },
    );
    // a hidden page does not run animations, and nobody should wait for one
    await Promise.race([flight.finished, wait(1400)]);
    onLand();
    target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(0.95)' }, { transform: 'scale(1)' }], {
      duration: 480,
      easing: 'ease-out',
    });
    await wait(520);
  } finally {
    ghost.remove();
    dialog.classList.remove('ws-moving');
  }
}
