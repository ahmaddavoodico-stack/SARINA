type Entry = { value: unknown; expiresAt: number };
type PendingEntry = { promise: Promise<unknown>; generation: number };

const values = new Map<string, Entry>();
const pending = new Map<string, PendingEntry>();
const generations = new Map<string, number>();
const DEFAULT_TTL_MS = 120_000;
const MAX_TTL_MS = 30 * 60_000;
const MAX_ENTRIES = 200;

function currentGeneration(key: string) {
  return generations.get(key) ?? 0;
}

function pruneExpired(now: number) {
  for (const [key, entry] of values) {
    if (entry.expiresAt <= now) values.delete(key);
  }
  while (values.size > MAX_ENTRIES) {
    const oldestKey = values.keys().next().value as string | undefined;
    if (oldestKey === undefined) break;
    values.delete(oldestKey);
  }
}

/**
 * Short-lived, bounded in-memory cache for data already authorized by the
 * current Supabase session. Nothing is written to localStorage or IndexedDB.
 * Concurrent callers share one request; invalidated in-flight requests cannot
 * repopulate the cache with stale data.
 */
export async function getMemoryCached<T>(
  key: string,
  loader: () => Promise<T>,
  options: { ttlMs?: number; force?: boolean } = {},
): Promise<T> {
  const now = Date.now();
  pruneExpired(now);

  const ttlCandidate = options.ttlMs ?? DEFAULT_TTL_MS;
  const ttlMs = Number.isFinite(ttlCandidate)
    ? Math.max(0, Math.min(ttlCandidate, MAX_TTL_MS))
    : DEFAULT_TTL_MS;

  const cached = values.get(key);
  if (!options.force && cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  // Deduplicate even forced refreshes: never start a second identical request
  // while the first one is still in flight.
  const existing = pending.get(key);
  if (existing) return existing.promise as Promise<T>;

  const generation = currentGeneration(key);
  const promise = Promise.resolve()
    .then(loader)
    .then((value) => {
      if (currentGeneration(key) === generation && ttlMs > 0) {
        values.set(key, { value, expiresAt: Date.now() + ttlMs });
        pruneExpired(Date.now());
      }
      return value;
    })
    .finally(() => {
      if (pending.get(key)?.promise === promise) pending.delete(key);
    });

  pending.set(key, { promise, generation });
  return promise;
}

/**
 * Invalidate one key or every key beginning with a prefix. A generation bump
 * prevents an older in-flight request from writing stale data after invalidation.
 */
export function invalidateMemoryCache(keyOrPrefix: string): void {
  const keys = new Set([...values.keys(), ...pending.keys()]);
  for (const key of keys) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      generations.set(key, currentGeneration(key) + 1);
      values.delete(key);
      pending.delete(key);
    }
  }
}
