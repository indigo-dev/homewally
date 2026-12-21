import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  RecipeImportError,
  decodeHtmlEntities,
  extractFirstUrl,
  fetchRecipeFromUrl,
  normalizeRecipeUrl,
  parseIngredientLine,
  parseIsoDurationMinutes,
  parseRecipeFromText,
  parseServings,
} from './recipeImport';

describe('recipeImport parsing', () => {
  it('validates and extracts recipe URLs safely', () => {
    expect(normalizeRecipeUrl('https://www.chefkoch.de/rezepte/123/Pasta.html')).toBe('https://www.chefkoch.de/rezepte/123/Pasta.html');
    expect(normalizeRecipeUrl('javascript:alert(1)')).toBeUndefined();
    expect(normalizeRecipeUrl('not-a-url')).toBeUndefined();
    expect(extractFirstUrl('Schau mal dieses Rezept: https://example.org/rezept/pasta-123! Super lecker')).toBe(
      'https://example.org/rezept/pasta-123',
    );
    expect(extractFirstUrl('nur text ohne link')).toBeUndefined();
  });

  it('parses ISO-8601 durations, servings and HTML entities', () => {
    expect(parseIsoDurationMinutes('PT15M')).toBe(15);
    expect(parseIsoDurationMinutes('PT1H30M')).toBe(90);
    expect(parseIsoDurationMinutes('P0DT0H45M')).toBe(45);
    expect(parseIsoDurationMinutes('20 Minuten')).toBe(20);
    expect(parseIsoDurationMinutes('')).toBeUndefined();

    expect(parseServings(4)).toBe(4);
    expect(parseServings('6 Portionen')).toBe(6);
    expect(parseServings(['4-6 servings', '4'])).toBe(4);
    expect(parseServings(99)).toBe(16);

    expect(decodeHtmlEntities('K&auml;sesp&auml;tzle &amp; R&ouml;stzwiebeln &#8211; Gro&szlig;mutters Art')).toBe(
      'Käsespätzle & Röstzwiebeln – Großmutters Art',
    );
  });

  it('splits German and English ingredient lines and guesses shopping categories', () => {
    expect(parseIngredientLine('500 g Spaghetti')).toEqual({ name: 'Spaghetti', amount: '500 g', cat: 'pantry' });
    expect(parseIngredientLine('2 EL Olivenöl')).toEqual({ name: 'Olivenöl', amount: '2 EL', cat: 'pantry' });
    expect(parseIngredientLine('400 g Hackfleisch')).toEqual({ name: 'Hackfleisch', amount: '400 g', cat: 'meat' });
    expect(parseIngredientLine('250 ml Milch')).toEqual({ name: 'Milch', amount: '250 ml', cat: 'dairy' });
    expect(parseIngredientLine('2-3 Karotten')).toEqual({ name: 'Karotten', amount: '2-3', cat: 'produce' });
    expect(parseIngredientLine('Salz und Pfeffer')).toEqual({ name: 'Salz und Pfeffer', cat: 'pantry' });
  });

  it('extracts a full Recipe from HTML with @graph JSON-LD and HowToSection instructions', () => {
    const html = `<!doctype html>
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@graph": [
                { "@type": "WebPage", "name": "Blog" },
                {
                  "@type": ["Recipe", "CreativeWork"],
                  "name": "Cremige Linsen-Bolognese &amp; Pasta",
                  "description": "Schnelles Familienessen f&uuml;r unter der Woche.",
                  "prepTime": "PT10M",
                  "cookTime": "PT15M",
                  "recipeYield": "4 Portionen",
                  "recipeCategory": "Vegetarisch, Pasta",
                  "recipeIngredient": [
                    "400 g Spaghetti",
                    "200 g rote Linsen",
                    "2 Karotten",
                    "1 Dose gehackte Tomaten"
                  ],
                  "recipeInstructions": [
                    {
                      "@type": "HowToSection",
                      "name": "Soße",
                      "itemListElement": [
                        { "@type": "HowToStep", "text": "<p>Karotten w&uuml;rfeln und kurz anbraten.</p>" },
                        { "@type": "HowToStep", "text": "Linsen und Tomaten zugeben und 15 Min. köcheln." }
                      ]
                    }
                  ]
                }
              ]
            }
          </script>
        </head>
        <body></body>
      </html>`;

    const recipe = parseRecipeFromText(html, 'https://rezepte.example.de/linsen-bolognese');
    expect(recipe).not.toBeNull();
    expect(recipe).toMatchObject({
      name: 'Cremige Linsen-Bolognese & Pasta',
      prepMin: 10,
      cookMin: 15,
      servings: 4,
      emoji: '🍝',
      builtIn: false,
    });
    expect(recipe!.tags).toEqual(expect.arrayContaining(['quick', 'veggie', 'pasta']));
    expect(recipe!.ingredients).toHaveLength(4);
    expect(recipe!.ingredients[0]).toEqual({ name: 'Spaghetti', amount: '400 g', cat: 'pantry' });
    expect(recipe!.ingredients[2]).toEqual({ name: 'Karotten', amount: '2', cat: 'produce' });
    expect(recipe!.steps).toEqual(['Karotten würfeln und kurz anbraten.', 'Linsen und Tomaten zugeben und 15 Min. köcheln.']);
    expect(recipe!.notes).toContain('https://rezepte.example.de/linsen-bolognese');
  });

  it('accepts raw pasted JSON-LD directly and returns null when no Recipe is present', () => {
    const rawJson = JSON.stringify({
      '@type': 'Recipe',
      name: 'Pfannkuchen',
      totalTime: 'PT20M',
      recipeIngredient: ['250 g Mehl', '400 ml Milch', '3 Eier'],
      recipeInstructions: 'Alles verrühren.\nIn der Pfanne ausbacken.',
    });
    const rec = parseRecipeFromText(rawJson);
    expect(rec?.name).toBe('Pfannkuchen');
    expect(rec?.prepMin).toBe(20);
    expect(rec?.steps).toEqual(['Alles verrühren.', 'In der Pfanne ausbacken.']);
    expect(parseRecipeFromText('<html><body>Kein Rezept</body></html>')).toBeNull();
  });
});

describe('fetchRecipeFromUrl (web fallback)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports cors_blocked on browser TypeError and parses valid HTML responses', async () => {
    await expect(fetchRecipeFromUrl('ftp://invalid')).rejects.toMatchObject({ code: 'invalid_url' });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchRecipeFromUrl('https://chefkoch.de/rezept')).rejects.toBeInstanceOf(RecipeImportError);
    await expect(fetchRecipeFromUrl('https://chefkoch.de/rezept')).rejects.toMatchObject({ code: 'cors_blocked' });

    const html = `<script type="application/ld+json">{"@type":"Recipe","name":"Tomatensuppe","recipeIngredient":["500 g Tomaten"]}</script>`;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(html, { status: 200 })));
    const rec = await fetchRecipeFromUrl('https://example.org/soup');
    expect(rec.name).toBe('Tomatensuppe');
    expect(rec.tags).toContain('soup');
  });
});
