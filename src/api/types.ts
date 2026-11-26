/**
 * Tipos da API do Open-Meteo (https://open-meteo.com) e do formato
 * normalizado que o resto do app consome.
 *
 * Os horários devolvidos pela API são ISO *sem* offset ("2026-11-26T06:00")
 * e já estão no fuso pedido em `timezone`. Guardamos as duas coisas:
 * a string local (para exibir) e o instante em epoch ms (para comparar com
 * `Date.now()` de qualquer lugar do mundo), derivado de `utc_offset_seconds`.
 */

// ---------------------------------------------------------------- resposta crua

export interface RawForecastResponse {
  latitude: number;
  longitude: number;
  timezone: string;
  timezone_abbreviation: string;
  utc_offset_seconds: number;
  elevation: number;
  current: {
    time: string;
    interval: number;
    temperature_2m: number | null;
    apparent_temperature: number | null;
    relative_humidity_2m: number | null;
    weather_code: number | null;
    wind_speed_10m: number | null;
    wind_gusts_10m: number | null;
    precipitation: number | null;
  };
  hourly: {
    time: string[];
    temperature_2m: (number | null)[];
    apparent_temperature: (number | null)[];
    precipitation_probability: (number | null)[];
    precipitation: (number | null)[];
    weather_code: (number | null)[];
    wind_speed_10m: (number | null)[];
    wind_gusts_10m: (number | null)[];
    uv_index: (number | null)[];
  };
  daily: {
    time: string[];
    weather_code: (number | null)[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    precipitation_sum: (number | null)[];
    precipitation_probability_max: (number | null)[];
    sunrise: (string | null)[];
    sunset: (string | null)[];
    uv_index_max: (number | null)[];
  };
}

// ----------------------------------------------------------------- normalizado

export interface HourPoint {
  /** ISO local sem offset, ex. "2026-11-26T06:00" */
  iso: string;
  /** instante real em epoch ms */
  epoch: number;
  tempC: number | null;
  feelsC: number | null;
  rainProbPct: number | null;
  precipMm: number | null;
  code: number | null;
  windKmh: number | null;
  gustKmh: number | null;
  uv: number | null;
}

export interface DayPoint {
  /** "2026-11-26" */
  date: string;
  /** meia-noite local do dia, em epoch ms */
  epoch: number;
  code: number | null;
  maxC: number | null;
  minC: number | null;
  precipSumMm: number | null;
  rainProbMaxPct: number | null;
  sunriseIso: string | null;
  sunriseEpoch: number | null;
  sunsetIso: string | null;
  sunsetEpoch: number | null;
  uvMax: number | null;
}

export interface NowPoint {
  iso: string;
  epoch: number;
  tempC: number | null;
  feelsC: number | null;
  humidityPct: number | null;
  code: number | null;
  windKmh: number | null;
  gustKmh: number | null;
  precipMm: number | null;
}

export interface Forecast {
  latitude: number;
  longitude: number;
  timezone: string;
  timezoneAbbreviation: string;
  utcOffsetSeconds: number;
  /** quando o app recebeu esta resposta (epoch ms) */
  fetchedAt: number;
  now: NowPoint;
  /** inclui as horas de `past_days`, em ordem crescente */
  hourly: HourPoint[];
  daily: DayPoint[];
}

// ----------------------------------------------------------------- geocoding

export interface RawGeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
  timezone?: string;
  population?: number;
}

export interface RawGeocodingResponse {
  results?: RawGeocodingResult[];
}

export interface PlaceSuggestion {
  name: string;
  /** "Pomerode, Santa Catarina, Brasil" */
  label: string;
  latitude: number;
  longitude: number;
  timezone: string;
}
