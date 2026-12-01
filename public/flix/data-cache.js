// Public data only. Never put authentication tokens or viewer identities here.
export const CATALOG_CACHE = 'sosoking.flix.public-catalog.v1';
export const RECOMMENDATIONS_CACHE = 'sosoking.flix.recommendations.v1';
export const CATALOG_TTL = 5 * 60 * 1000;
export const RECOMMENDATIONS_TTL = 60 * 60 * 1000;
const inFlight = new Map();
const MAX_RECORD_LENGTH = 750000;
const storage = () => { try { return globalThis.localStorage; } catch { return null; } };

export function cachedRecord(key, maxAge, { now = Date.now(), store = storage() } = {}) {
  try {
    const raw = store?.getItem(key);
    if (!raw || raw.length > MAX_RECORD_LENGTH) return null;
    const row = JSON.parse(raw);
    if (row.version !== 1 || !Number.isFinite(row.checkedAt) || row.checkedAt > now || now - row.checkedAt >= maxAge) return null;
    return row;
  } catch { return null; }
}

export function cachePublicValue(key, value, { now = Date.now(), store = storage() } = {}) {
  try {
    const raw = JSON.stringify({ version: 1, checkedAt: now, value });
    if (raw.length > MAX_RECORD_LENGTH) { store?.removeItem(key); return; }
    store?.setItem(key, raw);
  } catch { /* Viewing works when storage is full or blocked. */ }
}

export function invalidatePublicData() {
  try { storage()?.removeItem(CATALOG_CACHE); storage()?.removeItem(RECOMMENDATIONS_CACHE); } catch {}
}

export function cachedRead(key, fetchValue, { ttl, force = false, validate = value => value, store = storage(), now = () => Date.now(), locks = globalThis.navigator?.locks } = {}) {
  const active = inFlight.get(key);
  if (active) {
    // A manual refresh must not be satisfied by an in-flight cache-only read.
    if (!force || active.force) return active.promise;
    const retry = () => cachedRead(key, fetchValue, { ttl, force, validate, store, now, locks });
    return active.promise.then(retry, retry);
  }
  const started = now();
  const rawRecord = () => { try { return store?.getItem(key) ?? null; } catch { return null; } };
  const initialRaw = rawRecord();
  const replacedSinceStart = row => row.checkedAt > started || (row.checkedAt === started && rawRecord() !== initialRaw);
  const read = async () => {
    const row = cachedRecord(key, ttl, { store, now: now() });
    // A forced refresh can share a refresh already completed by another tab.
    if (row && (!force || replacedSinceStart(row))) {
      try { return validate(row.value); } catch { /* Invalid cache is replaced from the server. */ }
    }
    const value = validate(await fetchValue());
    // Publishing from an admin tab can update storage while this request is pending.
    const latest = cachedRecord(key, ttl, { store, now: now() });
    if (latest && replacedSinceStart(latest)) {
      try { return validate(latest.value); } catch {}
    }
    cachePublicValue(key, value, { store, now: now() });
    return value;
  };
  const pending = Promise.resolve().then(async () => {
    if (!locks?.request) return read();
    let entered = false;
    try { return await locks.request(key, () => { entered = true; return read(); }); }
    catch (error) {
      // Some browsers expose Web Locks but deny them. Do not retry a failed network read.
      if (entered) throw error;
      return read();
    }
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, { promise: pending, force });
  return pending;
}
