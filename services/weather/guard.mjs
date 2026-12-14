// Reserve small blocks atomically before issuing any billable upstream requests.
// A cold start may waste a partial block, but cannot reuse a spent reservation.
export function monthlyQuota(bucket, now = Date.now, limit = 90000) {
  let period,
    remaining = 0,
    exhausted = false,
    pending = Promise.resolve();
  async function take() {
    const month = new Date(now()).toISOString().slice(0, 7);
    if (period !== month) {
      period = month;
      remaining = 0;
      exhausted = false;
    }
    if (exhausted) return false;
    if (!remaining) {
      const file = bucket.file(month + '.count');
      let generation = 0,
        used = 0;
      try {
        const [meta] = await file.getMetadata();
        generation = meta.generation;
        used = Number(meta.metadata?.reserved);
        if (!generation || !Number.isSafeInteger(used) || used < 0) throw Error('Invalid quota state');
      } catch (e) {
        if (e.code !== 404) throw e;
      }
      if (used >= limit) {
        exhausted = true;
        return false;
      }
      const amount = Math.min(20, limit - used);
      await file.save('', {
        resumable: false,
        preconditionOpts: { ifGenerationMatch: generation },
        metadata: { metadata: { reserved: String(used + amount) } },
      });
      remaining = amount;
    }
    if (new Date(now()).toISOString().slice(0, 7) !== month) return false;
    remaining--;
    return true;
  }
  return () => {
    const result = pending.then(take);
    pending = result.catch(() => {});
    return result;
  };
}

export function checkAndroid(verifier, appId) {
  if (!appId) throw Error('Missing app identity');
  return async (token) => {
    if (!token || token.length > 4096) return false;
    try {
      return (await verifier.verifyToken(token)).appId === appId;
    } catch {
      return false;
    }
  };
}

export async function cloudGuard() {
  const { initializeApp } = await import('firebase-admin/app');
  const { getAppCheck } = await import('firebase-admin/app-check');
  const { getStorage } = await import('firebase-admin/storage');
  const { FIREBASE_PROJECT_ID, ANDROID_APP_ID, QUOTA_BUCKET } = process.env;
  if (!FIREBASE_PROJECT_ID || !QUOTA_BUCKET) throw Error('Missing weather service configuration');
  const app = initializeApp({ projectId: FIREBASE_PROJECT_ID });
  return { authorized: checkAndroid(getAppCheck(app), ANDROID_APP_ID), take: monthlyQuota(getStorage(app).bucket(QUOTA_BUCKET)) };
}
