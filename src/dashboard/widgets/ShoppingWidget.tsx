import { Fragment, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { softly, vtItem } from '../../lib/transition';
import { useStore } from '../../store';
import { shoppingSaved, BUILTIN, CATEGORIES, type ListEntry, type ShopItem } from '../../lib/shopping';
import { haptic } from '../../lib/haptics';
import { playSound, withSoundMuted } from '../../lib/sounds';
import { useShoppingCatalogExtras, useShoppingCategoryExtras } from '../../modules/shoppingProviders';
import { Head, stop, useDash, useUndo, type WidgetProps } from './shared';
import { t } from '../../i18n';
import { Sym } from '../../components/Sym';

export function ShoppingWidget(props: WidgetProps) {
  const { shopping } = useDash();
  return <ShoppingContents key={shopping.scope} {...props} />;
}
function ShoppingContents({ size, widget }: WidgetProps) {
  const { shopping, preview } = useDash();
  const { paint } = useStore();
  const [setUndo, undoNode] = useUndo();
  const [leaving, setLeaving] = useState<string[]>([]);
  const body = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const extraItems = useShoppingCatalogExtras();
  const extraCats = useShoppingCategoryExtras();
  const allCats = useMemo(() => [...CATEGORIES, ...extraCats], [extraCats]);
  const catOrder = useMemo(() => new Map<string, number>(allCats.map((c, i) => [c.id, i])), [allCats]);
  const catIcon = useMemo(() => new Map<string, string>(allCats.map((c) => [c.id, c.icon])), [allCats]);
  const catColor = useMemo(() => new Map<string, string>(allCats.map((c) => [c.id, c.color])), [allCats]);
  const items = useMemo(() => {
    const m = new Map<string, ShopItem>();
    for (const i of BUILTIN) m.set(i.id, i);
    for (const i of shopping.custom) m.set(i.id, i);
    for (const i of extraItems) m.set(i.id, i);
    return m;
  }, [shopping.custom, extraItems]);
  const list = useMemo(
    () =>
      shopping.list
        .map((e) => ({ e, item: items.get(e.itemId) }))
        .filter((x): x is { e: ListEntry; item: ShopItem } => !!x.item)
        .sort((a, b) => (catOrder.get(a.item.cat) ?? 99) - (catOrder.get(b.item.cat) ?? 99) || a.e.addedAt - b.e.addedAt),
    [shopping.list, items, catOrder],
  );

  // Measure wrapped names in the actual widget font. Hidden rows retain their grid slots for resizing.
  useLayoutEffect(() => {
    const el = body.current;
    const grid = el?.firstElementChild;
    if (!el || !grid) return;
    const measure = () => {
      const bottom = el.getBoundingClientRect().bottom;
      const rows = grid.querySelectorAll('button');
      const reserve = size === 't' && (rows.length < list.length || grid.getBoundingClientRect().bottom > bottom + 0.5) ? 26 : 0;
      let count = 0;
      for (const row of rows) {
        if (row.getBoundingClientRect().bottom > bottom - reserve + 0.5 || row.scrollWidth > row.clientWidth + 1) break;
        count++;
      }
      setShown(count);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [list, size]);

  const check = (entry: ListEntry, item: ShopItem) => {
    if (preview || leaving.includes(entry.itemId)) return;
    haptic('match');
    playSound('todoDone');
    setLeaving((l) => [...l, entry.itemId]);
    setTimeout(async () => {
      const saved = withSoundMuted(() => shopping.check(entry.itemId, entry)) && (await shoppingSaved());
      softly(
        () => {
          if (saved) setUndo({ label: item.emoji + ' ' + item.name, fn: () => shopping.restore(entry) });
          setLeaving((l) => l.filter((x) => x !== entry.itemId));
        },
        { items: true },
      );
    }, 440);
  };

  const reader = shopping.family && !shopping.canWrite;
  if (size === 's') {
    return (
      <div className="dw-count">
        <Head icon="🛒" iconName="shopping" title={shopping.family ? t('shopping.familyTitle') : t('dashboard.shopping')} />
        <div className="dw-count-num">{list.length}</div>
        <div className="dw-count-label">{reader ? t('shopping.readOnly') : t('dashboard.onList', { n: list.length })}</div>
        <div className="dw-count-emoji">
          {list.slice(0, 6).map(({ e, item }) => (
            <span key={e.itemId} style={{ '--cat': paint(catColor.get(item.cat)) } as CSSProperties}>
              <Sym emoji={item.emoji} fallback={catIcon.get(item.cat)} />
            </span>
          ))}
        </div>
        {undoNode}
      </div>
    );
  }

  return (
    <div className={`dw-shop ${size}`}>
      <Head
        icon="🛒"
        iconName="shopping"
        title={
          shopping.family ? t(shopping.canWrite ? 'shopping.familyTitle' : 'shopping.familyReader') : t('dashboard.widgets.shopping.title')
        }
        meta={
          size !== 't' && shown && shown < list.length ? t('shopping.shown', { shown, n: list.length }) + ' →' : list.length || undefined
        }
      />
      <div className="dw-body">
        <div className="dw-shop-window" ref={body}>
          <div className="dw-shop-grid">
            {list.length === 0 && <div className="dw-none">{t('dashboard.listEmpty')}</div>}
            {list.slice(0, size === 'm' ? 4 : 24).map(({ e, item }, index) => {
              const color = paint(catColor.get(item.cat));
              return (
                <Fragment key={e.itemId}>
                  {size === 'l' && item.cat !== list[index - 1]?.item.cat && (
                    <div className="dw-shop-dept" aria-hidden={index >= shown}>
                      {allCats.find((c) => c.id === item.cat)?.label}
                    </div>
                  )}
                  <button
                    disabled={!shopping.canWrite || index >= shown}
                    aria-hidden={index >= shown}
                    aria-disabled={leaving.includes(e.itemId) || !shopping.canWrite}
                    className={`dw-shop-item vt-item ${leaving.includes(e.itemId) ? 'leaving' : ''}`}
                    style={{ '--cat': color, ...vtItem(`dw-shop-${widget?.id}-${e.itemId}`) } as CSSProperties}
                    onClick={(ev) => {
                      stop(ev);
                      check(e, item);
                    }}
                    aria-label={
                      reader
                        ? undefined
                        : e.qty > 1
                          ? t('shopping.checkQty', { name: item.name, n: e.qty })
                          : t('shopping.check', { name: item.name })
                    }
                  >
                    <span className="dw-shop-emoji">
                      <Sym emoji={item.emoji} fallback={catIcon.get(item.cat)} />
                    </span>
                    <span className="dw-shop-name">{item.name}</span>
                    {e.qty > 1 && <span className="dw-shop-qty">{e.qty}×</span>}
                  </button>
                </Fragment>
              );
            })}
          </div>
          {size === 't' && shown > 0 && shown < list.length && (
            <div className="dw-shop-more">+ {t('shopping.more', { n: list.length - shown })} →</div>
          )}
        </div>
        {list.length > 0 && !shown && <div className="dw-shop-open">{t('shopping.list')} →</div>}
      </div>
      {undoNode}
    </div>
  );
}
