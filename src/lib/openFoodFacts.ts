import { nativeRequest } from '../native/http';
import { capabilities } from '../native/platform';
import type { CoreShoppingCategoryId } from '../modules/shoppingProviders';
import type { PrepCategory } from './prepping';
import { isRecord } from './persisted';

export interface ScannedFoodProduct {
  barcode: string;
  name: string;
  brand?: string;
  quantityText?: string;
  shoppingCategory: CoreShoppingCategoryId;
  prepCategory: PrepCategory;
  prepUnit: string;
}

/** Validates an 8-to-14-digit EAN / UPC / GTIN barcode. */
export function normalizeBarcode(raw: string): string | undefined {
  const digits = raw.replace(/\D+/g, '');
  if (digits.length < 8 || digits.length > 14) return undefined;
  return digits;
}

function classifyProduct(
  tags: string[],
  name: string,
): {
  shoppingCategory: CoreShoppingCategoryId;
  prepCategory: PrepCategory;
  prepUnit: string;
} {
  const corpus = `${tags.join(' ')} ${name}`.toLowerCase();
  if (/(en:waters|mineral-water|spring-water|wasser|trinkwasser)/i.test(corpus)) {
    return { shoppingCategory: 'drinks', prepCategory: 'water', prepUnit: 'L' };
  }
  if (/(en:beverages|juice|saft|milch|drink|tea|coffee|kaffee|tee)/i.test(corpus)) {
    return { shoppingCategory: 'drinks', prepCategory: 'water', prepUnit: 'L' };
  }
  if (/(en:dairies|milk|cheese|yogurt|butter|käse|joghurt|quark)/i.test(corpus)) {
    return { shoppingCategory: 'dairy', prepCategory: 'food', prepUnit: '×' };
  }
  if (/(en:meats|en:seafood|fish|fleisch|wurst|fisch)/i.test(corpus)) {
    return { shoppingCategory: 'meat', prepCategory: 'food', prepUnit: '×' };
  }
  if (/(en:breads|bakery|brot|brötchen|knäckebrot|zwieback)/i.test(corpus)) {
    return { shoppingCategory: 'bakery', prepCategory: 'food', prepUnit: '×' };
  }
  if (/(en:frozen|tiefkühl)/i.test(corpus)) {
    return { shoppingCategory: 'frozen', prepCategory: 'food', prepUnit: '×' };
  }
  if (/(en:fruits|en:vegetables|produce|obst|gemüse)/i.test(corpus)) {
    return { shoppingCategory: 'produce', prepCategory: 'food', prepUnit: '×' };
  }
  if (/(hygiene|soap|shampoo|seife|zahnpasta|toilettenpapier)/i.test(corpus)) {
    return { shoppingCategory: 'care', prepCategory: 'hygiene', prepUnit: '×' };
  }
  return { shoppingCategory: 'pantry', prepCategory: 'food', prepUnit: '×' };
}

export function parseOpenFoodFactsProduct(barcode: string, raw: unknown, lang: 'de' | 'en' = 'de'): ScannedFoodProduct | null {
  if (!isRecord(raw) || raw.status !== 1 || !isRecord(raw.product)) return null;
  const p = raw.product;
  const localized = lang === 'de' ? p.product_name_de : p.product_name_en;
  const baseName =
    (typeof localized === 'string' && localized.trim()) ||
    (typeof p.product_name === 'string' && p.product_name.trim()) ||
    (typeof p.product_name_de === 'string' && p.product_name_de.trim()) ||
    (typeof p.product_name_en === 'string' && p.product_name_en.trim()) ||
    '';
  if (!baseName) return null;

  const brand = typeof p.brands === 'string' && p.brands.trim() ? p.brands.split(',')[0].trim() : undefined;
  const quantityText = typeof p.quantity === 'string' && p.quantity.trim() ? p.quantity.trim() : undefined;
  const tags = Array.isArray(p.categories_tags) ? p.categories_tags.filter((x): x is string => typeof x === 'string') : [];
  const classified = classifyProduct(tags, baseName);

  return {
    barcode,
    name: baseName,
    brand,
    quantityText,
    ...classified,
  };
}

/** Looks up a product by EAN/UPC barcode against the free, open OpenFoodFacts v2 API (no key required). */
export async function lookupOpenFoodFacts(rawBarcode: string, lang: 'de' | 'en' = 'de'): Promise<ScannedFoodProduct | null> {
  const barcode = normalizeBarcode(rawBarcode);
  if (!barcode) return null;
  const url = `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,product_name_de,product_name_en,brands,quantity,categories_tags`;

  let data: unknown;
  if (capabilities.nativeHttp) {
    const res = await nativeRequest('get', {
      url,
      responseType: 'json',
      headers: { Accept: 'application/json', 'User-Agent': 'HomeWally (+https://github.com/indigo-dev/homewally)' },
      connectTimeout: 10_000,
      readTimeout: 10_000,
    });
    if (res.status === 404) return null;
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
    data = res.data;
  } else {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  }

  return parseOpenFoodFactsProduct(barcode, data, lang);
}
