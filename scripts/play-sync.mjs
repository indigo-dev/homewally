/**
 * Syncs Play Store listings (title, short & full descriptions), app contact details, and optional
 * store graphics from `play/` to Google Play via the Android Publisher API v3.
 *
 * Authentication uses the same `PLAY_SERVICE_ACCOUNT_JSON` secret already used by `.github/workflows/android.yml`
 * (either via the env var `PLAY_SERVICE_ACCOUNT_JSON` or a local file path in `PLAY_SERVICE_ACCOUNT_FILE`).
 * Zero external npm dependencies: uses Node's built-in `node:crypto` + `fetch`.
 */
import { createSign } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const API_BASE = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const UPLOAD_BASE = 'https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';

const PLAY_DIR = resolve('play');
const DRY_RUN = process.argv.includes('--dry-run');

function b64url(input) {
  return Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function loadServiceAccount() {
  const inline = process.env.PLAY_SERVICE_ACCOUNT_JSON?.trim();
  const file = process.env.PLAY_SERVICE_ACCOUNT_FILE?.trim();
  const raw = inline || (file ? readFileSync(file, 'utf8') : '');
  if (!raw) {
    throw new Error('Missing credentials: set PLAY_SERVICE_ACCOUNT_JSON (raw JSON) or PLAY_SERVICE_ACCOUNT_FILE (path to JSON).');
  }
  const parsed = JSON.parse(raw);
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('Invalid service account JSON: client_email and private_key are required.');
  }
  return parsed;
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const sig = b64url(signer.sign(sa.private_key));
  const assertion = `${header}.${claim}.${sig}`;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!res.ok) {
    throw new Error(`OAuth token request failed (${res.status}): ${await res.text()}`);
  }
  const json = await res.json();
  return json.access_token;
}

async function api(token, url, opts = {}) {
  const res = await fetch(url, {
    ...opts,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(opts.body && !(opts.body instanceof Buffer) ? { 'Content-Type': 'application/json' } : {}),
      ...opts.headers,
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Play API ${opts.method ?? 'GET'} ${url} failed (${res.status}): ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

function readListing(langDir) {
  const read = (name) => readFileSync(join(langDir, name), 'utf8').trim();
  const title = read('title.txt');
  const shortDescription = read('short-description.txt');
  const fullDescription = read('full-description.txt');
  if (title.length > 30) throw new Error(`${langDir}: title exceeds 30 chars (${title.length})`);
  if (shortDescription.length > 80) throw new Error(`${langDir}: short-description exceeds 80 chars (${shortDescription.length})`);
  if (fullDescription.length > 4000) throw new Error(`${langDir}: full-description exceeds 4000 chars (${fullDescription.length})`);
  return { title, shortDescription, fullDescription };
}

function listPngs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .sort()
    .map((f) => join(dir, f));
}

async function uploadImages(token, pkg, editId, lang, imageType, files) {
  if (files.length === 0) return;
  await api(token, `${API_BASE}/${pkg}/edits/${editId}/listings/${lang}/${imageType}`, { method: 'DELETE' });
  for (const file of files) {
    const data = readFileSync(file);
    const mime = /\.jpe?g$/i.test(file) ? 'image/jpeg' : 'image/png';
    await api(token, `${UPLOAD_BASE}/${pkg}/edits/${editId}/listings/${lang}/${imageType}?uploadType=media`, {
      method: 'POST',
      headers: { 'Content-Type': mime },
      body: data,
    });
    console.log(`  uploaded ${lang}/${imageType}: ${file}`);
  }
}

async function main() {
  const details = JSON.parse(readFileSync(join(PLAY_DIR, 'details.json'), 'utf8'));
  const pkg = details.packageName;
  const listingsRoot = join(PLAY_DIR, 'listings');
  const languages = readdirSync(listingsRoot).filter((name) => existsSync(join(listingsRoot, name, 'title.txt')));

  const listings = Object.fromEntries(languages.map((lang) => [lang, readListing(join(listingsRoot, lang))]));
  console.log(`Validated ${languages.length} Play Store listings for ${pkg}: ${languages.join(', ')}`);

  if (DRY_RUN) {
    for (const [lang, l] of Object.entries(listings)) {
      console.log(`  [${lang}] title=${l.title.length}/30, short=${l.shortDescription.length}/80, full=${l.fullDescription.length}/4000`);
    }
    return;
  }

  const sa = loadServiceAccount();
  const token = await getAccessToken(sa);
  const edit = await api(token, `${API_BASE}/${pkg}/edits`, { method: 'POST', body: '{}' });
  const editId = edit.id;
  console.log(`Opened Play Console edit ${editId}`);

  const sharedGraphics = join(PLAY_DIR, 'graphics');
  for (const [lang, listing] of Object.entries(listings)) {
    await api(token, `${API_BASE}/${pkg}/edits/${editId}/listings/${lang}`, {
      method: 'PUT',
      body: JSON.stringify({ language: lang, ...listing }),
    });
    console.log(`Updated listing texts for ${lang}`);

    const langGraphics = join(listingsRoot, lang, 'graphics');
    const pickFile = (name) => {
      if (existsSync(join(langGraphics, name))) return [join(langGraphics, name)];
      if (existsSync(join(sharedGraphics, name))) return [join(sharedGraphics, name)];
      return [];
    };
    const pickDir = (name) => {
      const specific = listPngs(join(langGraphics, name));
      return specific.length ? specific : listPngs(join(sharedGraphics, name));
    };

    await uploadImages(token, pkg, editId, lang, 'icon', pickFile('icon.png'));
    await uploadImages(token, pkg, editId, lang, 'featureGraphic', pickFile('featureGraphic.png'));
    await uploadImages(token, pkg, editId, lang, 'phoneScreenshots', pickDir('phoneScreenshots'));
    await uploadImages(token, pkg, editId, lang, 'sevenInchScreenshots', pickDir('sevenInchScreenshots'));
    await uploadImages(token, pkg, editId, lang, 'tenInchScreenshots', pickDir('tenInchScreenshots'));
  }

  await api(token, `${API_BASE}/${pkg}/edits/${editId}/details`, {
    method: 'PUT',
    body: JSON.stringify({
      defaultLanguage: details.defaultLanguage,
      contactEmail: details.contactEmail,
      contactWebsite: details.contactWebsite,
    }),
  });
  console.log(`Updated app details (defaultLanguage=${details.defaultLanguage})`);

  try {
    await api(token, `${API_BASE}/${pkg}/edits/${editId}:commit`, { method: 'POST', body: '{}' });
  } catch (err) {
    if (!String(err.message).includes('changesNotSentForReview')) throw err;
    console.log('App is in draft / managed publishing – committing with changesNotSentForReview=true');
    await api(token, `${API_BASE}/${pkg}/edits/${editId}:commit?changesNotSentForReview=true`, {
      method: 'POST',
      body: '{}',
    });
  }
  console.log(`Committed Play Console edit ${editId} successfully.`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
