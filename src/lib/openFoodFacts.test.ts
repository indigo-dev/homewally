import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookupOpenFoodFacts, normalizeBarcode, parseOpenFoodFactsProduct } from './openFoodFacts';

describe('OpenFoodFacts barcode lookup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates 8..14 digit EAN/UPC barcodes', () => {
    expect(normalizeBarcode('4001724819806')).toBe('4001724819806');
    expect(normalizeBarcode('4001 7248 19806')).toBe('4001724819806');
    expect(normalizeBarcode('1234')).toBeUndefined();
  });

  it('maps OpenFoodFacts product metadata into Shopping & Prepping categories', () => {
    const water = parseOpenFoodFactsProduct(
      '4000123456789',
      {
        status: 1,
        product: {
          product_name_de: 'Stilles Mineralwasser',
          brands: 'Gerolsteiner',
          quantity: '1,5 L',
          categories_tags: ['en:beverages', 'en:waters'],
        },
      },
      'de',
    );
    expect(water).toEqual({
      barcode: '4000123456789',
      name: 'Stilles Mineralwasser',
      brand: 'Gerolsteiner',
      quantityText: '1,5 L',
      shoppingCategory: 'drinks',
      prepCategory: 'water',
      prepUnit: 'L',
    });

    expect(parseOpenFoodFactsProduct('4000123456789', { status: 0 })).toBeNull();
  });

  it('fetches product data from world.openfoodfacts.org', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: 1,
            product: { product_name: 'Haferflocken', quantity: '500 g', categories_tags: ['en:cereals'] },
          }),
          { status: 200 },
        ),
      ),
    );
    const res = await lookupOpenFoodFacts('4001724819806', 'de');
    expect(res).toMatchObject({ name: 'Haferflocken', shoppingCategory: 'pantry', prepCategory: 'food' });
  });
});
