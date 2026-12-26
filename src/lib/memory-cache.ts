type Entry = { value: unknown; expiresAt: number };

const values = new Map<string, Entry>();
const pending = new Map<string, Promise<unknown>>();

/**
 * Short-lived, in-memory cache for data already authorized by the current
 * Supabase session. Nothing is written to localStorage or IndexedDB.
 */
export async function getMemoryCached<T>(
  key: string,
  loader: () => Promise<T>,
  options: { ttlMs?: number; force?: boolean } = {},
): Promise<T> {
  const ttlMs = options.ttlMs ?? 120_000;
  const cached = values.get(key);
  if (!options.force && cached && cached.expiresAt > Date.now()) {
    return cached.value as T;
  }

  const existing = pending.get(key);
  if (existing) return existing as Promise<T>;

  const request = Promise.resolve()
    .then(loader)
    .then((value) => {
      values.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      pending.delete(key);
    });

  pending.set(key, request);
  return request;
}

export function invalidateMemoryCache(keyOrPrefix: string): void {
  for (const key of values.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) values.delete(key);
  }
  for (const key of pending.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) pending.delete(key);
  }
}
