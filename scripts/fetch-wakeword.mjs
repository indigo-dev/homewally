// Downloads the offline speech model for the Android wake word "OK Wally" (Vosk, English, Apache 2.0).
// The matching Vosk library comes from Maven Central through android/app/build.gradle.
// Run automatically by `npm run android:sync` and `.github/workflows/android.yml`.
//
//   node scripts/fetch-wakeword.mjs           -> fetch if it is missing
//   node scripts/fetch-wakeword.mjs --force   -> download again
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Keep in step with MODEL_NAME in WakeWordEngine.java
const MODEL_NAME = 'vosk-model-small-en-us-0.15';
const MODEL_URL = `https://alphacephei.com/vosk/models/${MODEL_NAME}.zip`;
const MODEL_SHA256 = '30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498';
const ASSETS_DIR = join('android', 'app', 'src', 'main', 'assets');
const MODEL_DEST = join(ASSETS_DIR, 'wakeword', MODEL_NAME);
const MODEL_FILES = ['am/final.mdl', 'conf/model.conf', 'graph/HCLr.fst', 'graph/Gr.fst', 'ivector/final.ie'];

// Downloads of the previous sherpa-onnx engine. Left in place, they would still be packed into local builds.
const LEGACY_FILES = [
  join('android', 'app', 'libs', 'sherpa-onnx-2.0.3.aar'),
  ...['encoder.onnx', 'decoder.onnx', 'joiner.onnx', 'tokens.txt'].map((f) => join(ASSETS_DIR, 'kws', f)),
];

function unzip(archive, dest) {
  if (process.platform === 'linux') {
    execFileSync('unzip', ['-q', archive, '-d', dest], { stdio: 'inherit' });
    return;
  }
  // bsdtar on Windows and macOS reads zip files. Git Bash has its own tar that does not, hence the full path.
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  execFileSync(tar, ['-xf', archive, '-C', dest], { stdio: 'inherit' });
}

async function ensureModel() {
  const force = process.argv.includes('--force');
  if (!force && MODEL_FILES.every((f) => existsSync(join(MODEL_DEST, f)))) {
    console.log(`Wake-word model already present: ${MODEL_DEST}`);
    return;
  }
  const tmp = mkdtempSync(join(tmpdir(), 'homewally-wakeword-'));
  try {
    console.log(`Downloading ${MODEL_URL} ...`);
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${MODEL_URL}`);
    const data = Buffer.from(await res.arrayBuffer());
    const hash = createHash('sha256').update(data).digest('hex');
    if (hash !== MODEL_SHA256) throw new Error(`Unexpected checksum for ${MODEL_URL}: ${hash}`);
    const archive = join(tmp, 'model.zip');
    writeFileSync(archive, data);
    unzip(archive, tmp);
    const extracted = join(tmp, MODEL_NAME);
    const missing = MODEL_FILES.filter((f) => !existsSync(join(extracted, f)));
    if (missing.length) throw new Error(`Missing files in ${MODEL_NAME}: ${missing.join(', ')}`);
    rmSync(MODEL_DEST, { recursive: true, force: true });
    mkdirSync(MODEL_DEST, { recursive: true });
    cpSync(extracted, MODEL_DEST, { recursive: true });
    console.log(`Extracted ${MODEL_NAME} (${(data.length / 1024 / 1024).toFixed(1)} MB download) -> ${MODEL_DEST}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

for (const file of LEGACY_FILES) rmSync(file, { force: true });
await ensureModel();
