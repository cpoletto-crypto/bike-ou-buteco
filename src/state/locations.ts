import type { PlaceSuggestion } from '../api/types';
import type { Place, Settings } from './settings';
import { dropCache } from './cache';

/** "Pomerode, SC" → "pomerode-sc" */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'local';
}

export function placeFromSuggestion(s: PlaceSuggestion, existing: Place[]): Place {
  const base = slugify(`${s.name}-${s.latitude.toFixed(2)}-${s.longitude.toFixed(2)}`);
  let id = base;
  let n = 2;
  while (existing.some((p) => p.id === id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  return {
    id,
    name: s.name,
    label: s.label,
    latitude: s.latitude,
    longitude: s.longitude,
    timezone: s.timezone === 'auto' ? 'auto' : s.timezone,
  };
}

export function addPlace(settings: Settings, place: Place): Settings {
  const already = settings.places.find(
    (p) =>
      Math.abs(p.latitude - place.latitude) < 0.01 &&
      Math.abs(p.longitude - place.longitude) < 0.01,
  );
  if (already) return { ...settings, activePlaceId: already.id };
  return {
    ...settings,
    places: [...settings.places, place],
    activePlaceId: place.id,
  };
}

export function removePlace(settings: Settings, placeId: string): Settings {
  if (settings.places.length <= 1) return settings;
  const places = settings.places.filter((p) => p.id !== placeId);
  dropCache(placeId);
  const activePlaceId =
    settings.activePlaceId === placeId ? places[0]!.id : settings.activePlaceId;
  return { ...settings, places, activePlaceId };
}

export function movePlace(settings: Settings, placeId: string, delta: number): Settings {
  const i = settings.places.findIndex((p) => p.id === placeId);
  if (i < 0) return settings;
  const j = i + delta;
  if (j < 0 || j >= settings.places.length) return settings;
  const places = [...settings.places];
  const a = places[i]!;
  const b = places[j]!;
  places[i] = b;
  places[j] = a;
  return { ...settings, places };
}
