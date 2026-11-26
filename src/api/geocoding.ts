import type { PlaceSuggestion, RawGeocodingResponse } from './types';

export const GEOCODING_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';

/** Monta "Pomerode, Santa Catarina, Brasil" a partir dos campos do resultado. */
export function placeLabel(parts: {
  name: string;
  admin1?: string;
  country?: string;
}): string {
  return [parts.name, parts.admin1, parts.country].filter(Boolean).join(', ');
}

export async function searchPlaces(
  query: string,
  init?: { signal?: AbortSignal; count?: number },
): Promise<PlaceSuggestion[]> {
  const name = query.trim();
  if (name.length < 2) return [];

  const params = new URLSearchParams({
    name,
    count: String(init?.count ?? 8),
    language: 'pt',
    format: 'json',
  });

  const res = await fetch(`${GEOCODING_ENDPOINT}?${params.toString()}`, {
    signal: init?.signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Busca de locais respondeu ${res.status}`);

  const data = (await res.json()) as RawGeocodingResponse;
  return (data.results ?? []).map((r) => ({
    name: r.name,
    label: placeLabel(r),
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone ?? 'auto',
  }));
}

/** debounce simples, com cancelamento da chamada pendente. */
export function debounce<A extends unknown[]>(
  fn: (...args: A) => void,
  ms: number,
): ((...args: A) => void) & { cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wrapped = (...args: A) => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  wrapped.cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  return wrapped;
}
