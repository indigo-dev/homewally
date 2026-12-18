import { useMemo, useState, type CSSProperties } from 'react';
import { softly, vtItem } from '../../lib/transition';
import { useStore } from '../../store';
import { shoppingSaved, BUILTIN, CATEGORIES, type ListEntry, type ShopItem } from '../../lib/shopping';
import { useShoppingCatalogExtras, useShoppingCategoryExtras } from '../../modules/shoppingProviders';
import { Head, stop, useDash, useUndo, type WidgetProps } from './shared';
import { t } from '../../i18n';
import { Sym } from '../../components/Sym';

export function ShoppingWidget(props: WidgetProps) {
  const { shopping } = useDash();
  return <ShoppingContents key={shopping.scope} {...props} />;
}
function ShoppingContents({ size }: WidgetProps) {
  const { shopping } = useDash();
  const { paint } = useStore();
  const [setUndo, undoNode] = useUndo();
  const [leaving, setLeaving] = useState<string[]>([]);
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
  const list = shopping.list
    .map((e) => ({ e, item: items.get(e.itemId) }))
    .filter((x): x is { e: ListEntry; item: ShopItem } => !!x.item)
    .sort((a, b) => (catOrder.get(a.item.cat) ?? 99) - (catOrder.get(b.item.cat) ?? 99));

  const check = (entry: ListEntry, item: ShopItem) => {
    setLeaving((l) => [...l, entry.itemId]);
    setTimeout(async () => {
      const saved = shopping.check(entry.itemId, entry) && (await shoppingSaved());
      softly(
        () => {
          if (saved) setUndo({ label: item.emoji + ' ' + item.name, fn: () => shopping.restore(entry) });
          setLeaving((l) => l.filter((x) => x !== entry.itemId));
        },
        { items: true },
      );
    }, 350);
  };

  if (size === 's') {
    return (
      <div className="dw-count">
        <Head icon="🛒" iconName="shopping" title={shopping.family ? t('shopping.familyTitle') : t('dashboard.shopping')} />
        <div className="dw-count-num">{list.length}</div>
        <div className="dw-count-label">{t('dashboard.onList', { n: list.length })}</div>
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
        meta={list.length || undefined}
      />
      <div className={`dw-body dw-scroll ${size === 'm' || size === 'l' ? 'tiles' : ''}`}>
        {list.length === 0 && <div className="dw-none">{t('dashboard.listEmpty')}</div>}
        {list.map(({ e, item }) => {
          const color = paint(catColor.get(item.cat));
          return (
            <button
              disabled={!shopping.canWrite}
              key={e.itemId}
              className={`dw-shop-item vt-item ${leaving.includes(e.itemId) ? 'leaving' : ''}`}
              style={{ '--cat': color, ...vtItem(`dw-shop-${e.itemId}`) } as CSSProperties}
              onClick={(ev) => {
                stop(ev);
                check(e, item);
              }}
              aria-label={t('dashboard.check', { name: item.name })}
            >
              <span className="dw-shop-emoji">
                <Sym emoji={item.emoji} fallback={catIcon.get(item.cat)} />
              </span>
              <span className="dw-shop-name">{item.name}</span>
              {e.qty > 1 && <span className="dw-shop-qty">{e.qty}×</span>}
            </button>
          );
        })}
      </div>
      {undoNode}
    </div>
  );
}
