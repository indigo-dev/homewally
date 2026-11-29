// Downloads the Android offline wake-word engine (sherpa-onnx AAR, 16 KB page-size compliant for Android 15/16)
// and the small (~3.3M int8) English/bilingual keyword-spotting model for "Hey Wally".
// Run automatically by `npm run android:sync` and `.github/workflows/android.yml`.
//
//   node scripts/fetch-wakeword.mjs           -> fetch what is missing
//   node scripts/fetch-wakeword.mjs --force   -> re-download everything
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SHERPA_VERSION = '2.0.3';
const AAR_NAME = `sherpa-onnx-${SHERPA_VERSION}.aar`;
const AAR_URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/v${SHERPA_VERSION}/${AAR_NAME}`;
const AAR_DEST = join('android', 'app', 'libs', AAR_NAME);

// IMPORTANT: Use the standard (non-"-mobile") archive. The "-mobile" variant ran `onnx.quant.pre_process`,
// which constant-folds dynamic shapes into static `ortshared_*` tensors and crashes ONNX Runtime in
// `/downsample/Reshape_1` (`Input shape:{17,1,128}, requested shape:{8,2,1,128}`) under sherpa-onnx 2.x.
const MODEL_DIR = 'sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01';
const MODEL_URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/${MODEL_DIR}.tar.bz2`;
const ASSETS_DIR = join('android', 'app', 'src', 'main', 'assets', 'kws');

const force = process.argv.includes('--force');

async function download(url, dest) {
  console.log(`Downloading ${url} ...`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(dest, buf);
  console.log(`  saved ${(buf.length / 1024 / 1024).toFixed(1)} MB -> ${dest}`);
}

async function ensureAar() {
  if (!force && existsSync(AAR_DEST)) {
    console.log(`AAR already present: ${AAR_DEST}`);
    return;
  }
  mkdirSync(join('android', 'app', 'libs'), { recursive: true });
  await download(AAR_URL, AAR_DEST);
}

async function ensureModel() {
  const expected = ['encoder.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt'];
  const encoderPath = join(ASSETS_DIR, 'encoder.onnx');
  const hasBrokenPreprocessedEncoder =
    existsSync(encoderPath) && readFileSync(encoderPath).toString('latin1').includes('onnx.quant.pre_process');
  if (!force && !hasBrokenPreprocessedEncoder && expected.every((f) => existsSync(join(ASSETS_DIR, f)))) {
    console.log(`KWS model already present in ${ASSETS_DIR}`);
    return;
  }
  if (hasBrokenPreprocessedEncoder) {
    console.log('Replacing legacy pre-processed mobile encoder.onnx with standard dynamic-shape model...');
  }
  mkdirSync(ASSETS_DIR, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'homewally-kws-'));
  try {
    const archive = join(tmp, `${MODEL_DIR}.tar.bz2`);
    await download(MODEL_URL, archive);
    execFileSync('tar', ['-xjf', archive, '-C', tmp], { stdio: 'inherit' });
    const extracted = join(tmp, MODEL_DIR);
    const files = readdirSync(extracted);
    const pick = (prefix, preferInt8 = true) => {
      const hits = files.filter((f) => f.startsWith(prefix) && f.endsWith('.onnx'));
      if (preferInt8) {
        const q = hits.find((f) => f.includes('.int8.'));
        if (q) return q;
      }
      return hits.find((f) => !f.includes('.int8.')) ?? hits[0];
    };
    const encoder = pick('encoder-', true);
    const decoder = pick('decoder-', false);
    const joiner = pick('joiner-', true);
    if (!encoder || !decoder || !joiner || !files.includes('tokens.txt')) {
      throw new Error(`Unexpected files in ${MODEL_DIR}: ${files.join(', ')}`);
    }
    copyFileSync(join(extracted, encoder), join(ASSETS_DIR, 'encoder.onnx'));
    copyFileSync(join(extracted, decoder), join(ASSETS_DIR, 'decoder.onnx'));
    copyFileSync(join(extracted, joiner), join(ASSETS_DIR, 'joiner.onnx'));
    copyFileSync(join(extracted, 'tokens.txt'), join(ASSETS_DIR, 'tokens.txt'));
    console.log(`Extracted model (${encoder}, ${decoder}, ${joiner}, tokens.txt) -> ${ASSETS_DIR}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

await ensureAar();
await ensureModel();
