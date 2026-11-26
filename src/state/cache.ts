import type { Forecast } from '../api/types';

export const CACHE_PREFIX = 'bob.forecast.';
/** acima disso o dado é considerado velho e vale revalidar */
export const STALE_AFTER_MS = 15 * 60 * 1000;

function key(placeId: string): string {
  return `${CACHE_PREFIX}${placeId}`;
}

export function readCache(placeId: string, storage: Storage = localStorage): Forecast | null {
  try {
    const raw = storage.getItem(key(placeId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Forecast;
    if (!parsed?.hourly?.length || !parsed?.daily?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCache(
  placeId: string,
  forecast: Forecast,
  storage: Storage = localStorage,
): void {
  try {
    storage.setItem(key(placeId), JSON.stringify(forecast));
  } catch {
    // cota cheia ou modo privado: o app funciona sem cache
  }
}

export function dropCache(placeId: string, storage: Storage = localStorage): void {
  try {
    storage.removeItem(key(placeId));
  } catch {
    /* ignora */
  }
}

export function ageMs(forecast: Forecast, now = Date.now()): number {
  return now - forecast.fetchedAt;
}

export function isStale(
  forecast: Forecast,
  now = Date.now(),
  maxAgeMs = STALE_AFTER_MS,
): boolean {
  return ageMs(forecast, now) > maxAgeMs;
}
