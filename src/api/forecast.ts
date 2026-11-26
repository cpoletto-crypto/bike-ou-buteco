import type {
  DayPoint,
  Forecast,
  HourPoint,
  NowPoint,
  RawForecastResponse,
} from './types';

export const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';

export const CURRENT_FIELDS = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'precipitation',
] as const;

export const HOURLY_FIELDS = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'uv_index',
] as const;

export const DAILY_FIELDS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'sunrise',
  'sunset',
  'uv_index_max',
] as const;

export interface ForecastQuery {
  latitude: number;
  longitude: number;
  timezone: string;
  forecastDays?: number;
  pastDays?: number;
}

/** Monta a URL de uma única chamada ao /v1/forecast com tudo que o app usa. */
export function buildForecastUrl(q: ForecastQuery): string {
  const params = new URLSearchParams({
    latitude: q.latitude.toFixed(4),
    longitude: q.longitude.toFixed(4),
    current: CURRENT_FIELDS.join(','),
    hourly: HOURLY_FIELDS.join(','),
    daily: DAILY_FIELDS.join(','),
    timezone: q.timezone,
    forecast_days: String(q.forecastDays ?? 7),
    past_days: String(q.pastDays ?? 1),
    temperature_unit: 'celsius',
    wind_speed_unit: 'kmh',
    precipitation_unit: 'mm',
  });
  return `${FORECAST_ENDPOINT}?${params.toString()}`;
}

/**
 * Converte um ISO local sem offset ("2026-11-26T06:00") no instante real,
 * usando o offset do fuso devolvido pela API.
 */
export function localIsoToEpoch(iso: string, utcOffsetSeconds: number): number {
  // Date.parse de "…Z" lê como UTC; subtrair o offset devolve o instante real.
  let s = iso;
  if (s.length === 10) s += 'T00:00:00'; // só a data
  else if (s.length === 16) s += ':00'; // sem segundos
  return Date.parse(`${s}Z`) - utcOffsetSeconds * 1000;
}

function at<T>(arr: readonly T[] | undefined, i: number): T | null {
  const v = arr?.[i];
  return v === undefined ? null : v;
}

/** Normaliza a resposta crua no formato que o resto do app consome. */
export function normalizeForecast(raw: RawForecastResponse, fetchedAt = Date.now()): Forecast {
  const offset = raw.utc_offset_seconds;
  const toEpoch = (iso: string) => localIsoToEpoch(iso, offset);

  const hourly: HourPoint[] = raw.hourly.time.map((iso, i) => ({
    iso,
    epoch: toEpoch(iso),
    tempC: at(raw.hourly.temperature_2m, i),
    feelsC: at(raw.hourly.apparent_temperature, i),
    rainProbPct: at(raw.hourly.precipitation_probability, i),
    precipMm: at(raw.hourly.precipitation, i),
    code: at(raw.hourly.weather_code, i),
    windKmh: at(raw.hourly.wind_speed_10m, i),
    gustKmh: at(raw.hourly.wind_gusts_10m, i),
    uv: at(raw.hourly.uv_index, i),
  }));

  const daily: DayPoint[] = raw.daily.time.map((date, i) => {
    const sunriseIso = at(raw.daily.sunrise, i);
    const sunsetIso = at(raw.daily.sunset, i);
    return {
      date,
      epoch: toEpoch(`${date}T00:00`),
      code: at(raw.daily.weather_code, i),
      maxC: at(raw.daily.temperature_2m_max, i),
      minC: at(raw.daily.temperature_2m_min, i),
      precipSumMm: at(raw.daily.precipitation_sum, i),
      rainProbMaxPct: at(raw.daily.precipitation_probability_max, i),
      sunriseIso,
      sunriseEpoch: sunriseIso ? toEpoch(sunriseIso) : null,
      sunsetIso,
      sunsetEpoch: sunsetIso ? toEpoch(sunsetIso) : null,
      uvMax: at(raw.daily.uv_index_max, i),
    };
  });

  const now: NowPoint = {
    iso: raw.current.time,
    epoch: toEpoch(raw.current.time),
    tempC: raw.current.temperature_2m,
    feelsC: raw.current.apparent_temperature,
    humidityPct: raw.current.relative_humidity_2m,
    code: raw.current.weather_code,
    windKmh: raw.current.wind_speed_10m,
    gustKmh: raw.current.wind_gusts_10m,
    precipMm: raw.current.precipitation,
  };

  return {
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: raw.timezone,
    timezoneAbbreviation: raw.timezone_abbreviation,
    utcOffsetSeconds: offset,
    fetchedAt,
    now,
    hourly,
    daily,
  };
}

/** Busca e normaliza a previsão. Lança em erro de rede ou HTTP != 2xx. */
export async function fetchForecast(
  q: ForecastQuery,
  init?: { signal?: AbortSignal },
): Promise<Forecast> {
  const res = await fetch(buildForecastUrl(q), {
    signal: init?.signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Open-Meteo respondeu ${res.status}`);
  }
  const raw = (await res.json()) as RawForecastResponse;
  if (!raw?.hourly?.time?.length) {
    throw new Error('Resposta do Open-Meteo sem dados horários');
  }
  return normalizeForecast(raw);
}
