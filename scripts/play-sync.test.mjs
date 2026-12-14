import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(process.cwd());

describe('Play Store metadata & privacy policy', () => {
  it('keeps DE and EN store listing texts within Google Play character limits', () => {
    for (const lang of ['de-DE', 'en-US']) {
      const dir = resolve(ROOT, 'play/listings', lang);
      const title = readFileSync(resolve(dir, 'title.txt'), 'utf8').trim();
      const shortDesc = readFileSync(resolve(dir, 'short-description.txt'), 'utf8').trim();
      const fullDesc = readFileSync(resolve(dir, 'full-description.txt'), 'utf8').trim();

      expect(title.length).toBeGreaterThan(0);
      expect(title.length).toBeLessThanOrEqual(30);
      expect(shortDesc.length).toBeGreaterThan(10);
      expect(shortDesc.length).toBeLessThanOrEqual(80);
      expect(fullDesc.length).toBeGreaterThan(100);
      expect(fullDesc.length).toBeLessThanOrEqual(4000);
    }
  });

  it('has valid Play Store contact details and required store graphics', () => {
    const details = JSON.parse(readFileSync(resolve(ROOT, 'play/details.json'), 'utf8'));
    expect(details.packageName).toBe('io.github.indigodev.homewally');
    expect(details.contactEmail).toContain('@');
    expect(details.contactWebsite).toBe('https://homewally-privacy.web.app/');

    expect(existsSync(resolve(ROOT, 'play/graphics/icon.png'))).toBe(true);
    expect(existsSync(resolve(ROOT, 'play/graphics/featureGraphic.png'))).toBe(true);
  });

  it('ships a bilingual privacy policy page in public/privacy.html', () => {
    const html = readFileSync(resolve(ROOT, 'public/privacy.html'), 'utf8');
    expect(html).toContain('id="de"');
    expect(html).toContain('id="en"');
    expect(html).toContain('io.github.indigodev.homewally');
    expect(html).toContain('FOREGROUND_SERVICE_MICROPHONE');
    expect(html).not.toContain('github.com/indigo-dev/homewally');
    expect(html).toContain('OpenAI');
    expect(html).toContain('Splid');
  });

  it('targets a dedicated privacy site outside the app distribution', () => {
    const { hosting } = JSON.parse(readFileSync(resolve(ROOT, 'firebase.json'), 'utf8'));
    const { targets } = JSON.parse(readFileSync(resolve(ROOT, '.firebaserc'), 'utf8'));
    expect(hosting.public).toBe('hosting/privacy');
    expect(targets['gen-lang-client-0651970875'].hosting[hosting.target]).toEqual(['homewally-privacy']);
  });

  it('enables R8 mapping and native debug symbols in Android release builds with JNI keep rules', () => {
    const gradle = readFileSync(resolve(ROOT, 'android/app/build.gradle'), 'utf8');
    expect(gradle).toContain('minifyEnabled true');
    expect(gradle).toContain("debugSymbolLevel 'SYMBOL_TABLE'");

    const proguard = readFileSync(resolve(ROOT, 'android/app/proguard-rules.pro'), 'utf8');
    expect(proguard).toContain('io.github.indigodev.homewally.**');
    expect(proguard).toContain('com.k2fsa.sherpa.onnx.**');
    expect(proguard).toContain('com.getcapacitor.**');
  });

  it('fetches the dynamic-shape KWS model (not the broken pre-processed -mobile variant) and avoids sticky crash loops', () => {
    const fetchScript = readFileSync(resolve(ROOT, 'scripts/fetch-wakeword.mjs'), 'utf8');
    expect(fetchScript).toContain("const MODEL_DIR = 'sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01';");
    expect(fetchScript).not.toContain('3.3M-2024-01-01-mobile');

    const service = readFileSync(resolve(ROOT, 'android/app/src/main/java/io/github/indigodev/homewally/WakeWordService.java'), 'utf8');
    expect(service).not.toContain('START_STICKY');

    const mainActivity = readFileSync(resolve(ROOT, 'android/app/src/main/java/io/github/indigodev/homewally/MainActivity.java'), 'utf8');
    expect(mainActivity).toContain('setOnLongClickListener');
    expect(mainActivity).toContain('EDIT_TEXT_TYPE');

    const keywords = readFileSync(resolve(ROOT, 'android/app/src/main/assets/kws/keywords.txt'), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    expect(keywords.length).toBeGreaterThanOrEqual(10);
    // When tokens.txt is present locally (after wakeword:fetch), every BPE token in keywords.txt must exist in tokens.txt
    const tokensPath = resolve(ROOT, 'android/app/src/main/assets/kws/tokens.txt');
    if (existsSync(tokensPath)) {
      const vocab = new Set(
        readFileSync(tokensPath, 'utf8')
          .split(/\r?\n/)
          .map((l) => l.split(' ')[0])
          .filter(Boolean),
      );
      for (const line of keywords) {
        const tokenPart = line.split('@')[0].trim();
        for (const tok of tokenPart.split(/\s+/)) {
          expect(vocab.has(tok)).toBe(true);
        }
      }
    }
  });
});
