type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

declare global {
  interface Window {
    __offerzoneCache?: Map<string, CacheEntry<unknown>>;
  }
}

const getStore = () => {
  if (typeof window === "undefined") return new Map<string, CacheEntry<unknown>>();
  window.__offerzoneCache ??= new Map<string, CacheEntry<unknown>>();
  return window.__offerzoneCache;
};

export function getCachedValue<T>(key: string) {
  const entry = getStore().get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    getStore().delete(key);
    return null;
  }
  return entry.value;
}

export function setCachedValue<T>(key: string, value: T, ttlMs: number) {
  getStore().set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

export function deleteCachedValue(key: string) {
  getStore().delete(key);
}

export async function getOrSetCachedValue<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
) {
  const cached = getCachedValue<T>(key);
  if (cached !== null) return cached;

  const value = await loader();
  setCachedValue(key, value, ttlMs);
  return value;
}
