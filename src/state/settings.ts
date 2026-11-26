import {
  DEFAULT_RIDE_CONFIG,
  DEFAULT_SCHEDULES,
  DEFAULT_THRESHOLDS,
  type RideConfig,
  type RideSchedule,
  type Thresholds,
} from '../domain/config';

export const SETTINGS_KEY = 'bob.settings';
export const SETTINGS_VERSION = 1;

export interface Place {
  id: string;
  /** "Pomerode" */
  name: string;
  /** "Pomerode, Santa Catarina, Brasil" */
  label: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface Settings {
  version: number;
  places: Place[];
  activePlaceId: string;
  ride: RideConfig;
}

export const POMERODE: Place = {
  id: 'pomerode',
  name: 'Pomerode',
  label: 'Pomerode, Santa Catarina, Brasil',
  latitude: -26.74,
  longitude: -49.18,
  timezone: 'America/Sao_Paulo',
};

export function defaultSettings(): Settings {
  return {
    version: SETTINGS_VERSION,
    places: [{ ...POMERODE }],
    activePlaceId: POMERODE.id,
    ride: structuredCloneSafe(DEFAULT_RIDE_CONFIG),
  };
}

function structuredCloneSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

// ------------------------------------------------------- leitura tolerante

function asRecord(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function asNumber(v: unknown, fallback: number): number {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function asString(v: unknown, fallback: string): string {
  return typeof v === 'string' && v.trim() !== '' ? v : fallback;
}

function asWeekdays(v: unknown, fallback: number[]): number[] {
  if (!Array.isArray(v)) return [...fallback];
  const days = v
    .map((d) => asNumber(d, -1))
    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  const unique = [...new Set(days)].sort((a, b) => a - b);
  return unique.length > 0 ? unique : [...fallback];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function migrateSchedule(raw: unknown, index: number): RideSchedule {
  const r = asRecord(raw);
  const base = DEFAULT_SCHEDULES[Math.min(index, DEFAULT_SCHEDULES.length - 1)]!;
  return {
    id: asString(r['id'], `saida-${index + 1}`),
    label: asString(r['label'], base.label),
    startHour: clamp(Math.round(asNumber(r['startHour'], base.startHour)), 0, 23),
    startMinute: clamp(Math.round(asNumber(r['startMinute'], base.startMinute)), 0, 59),
    durationHours: clamp(asNumber(r['durationHours'], base.durationHours), 1, 12),
    weekdays: asWeekdays(r['weekdays'], base.weekdays),
    enabled: asBool(r['enabled'], base.enabled),
  };
}

function migrateThresholds(raw: unknown): Thresholds {
  const r = asRecord(raw);
  const d = DEFAULT_THRESHOLDS;
  const t: Thresholds = {
    rainProbOkPct: clamp(asNumber(r['rainProbOkPct'], d.rainProbOkPct), 0, 100),
    rainProbBadPct: clamp(asNumber(r['rainProbBadPct'], d.rainProbBadPct), 0, 100),
    precipOkMm: clamp(asNumber(r['precipOkMm'], d.precipOkMm), 0, 100),
    precipBadMm: clamp(asNumber(r['precipBadMm'], d.precipBadMm), 0, 200),
    gustOkKmh: clamp(asNumber(r['gustOkKmh'], d.gustOkKmh), 0, 200),
    gustBadKmh: clamp(asNumber(r['gustBadKmh'], d.gustBadKmh), 0, 300),
    feelsMinC: clamp(asNumber(r['feelsMinC'], d.feelsMinC), -40, 40),
    feelsMaxC: clamp(asNumber(r['feelsMaxC'], d.feelsMaxC), -20, 60),
    feelsToleranceC: clamp(asNumber(r['feelsToleranceC'], d.feelsToleranceC), 0, 15),
    checkDaylight: asBool(r['checkDaylight'], d.checkDaylight),
    darkBorderlineMinutes: clamp(
      Math.round(asNumber(r['darkBorderlineMinutes'], d.darkBorderlineMinutes)),
      0,
      180,
    ),
    wetRoadLookbackHours: clamp(
      Math.round(asNumber(r['wetRoadLookbackHours'], d.wetRoadLookbackHours)),
      0,
      24,
    ),
    wetRoadWarnMm: clamp(asNumber(r['wetRoadWarnMm'], d.wetRoadWarnMm), 0, 100),
    wetRoadBadMm: clamp(asNumber(r['wetRoadBadMm'], d.wetRoadBadMm), 0, 200),
  };
  // os limites "bad" nunca podem ficar abaixo dos "ok"
  t.rainProbBadPct = Math.max(t.rainProbBadPct, t.rainProbOkPct);
  t.precipBadMm = Math.max(t.precipBadMm, t.precipOkMm);
  t.gustBadKmh = Math.max(t.gustBadKmh, t.gustOkKmh);
  t.wetRoadBadMm = Math.max(t.wetRoadBadMm, t.wetRoadWarnMm);
  if (t.feelsMaxC < t.feelsMinC) {
    const min = t.feelsMaxC;
    t.feelsMaxC = t.feelsMinC;
    t.feelsMinC = min;
  }
  return t;
}

function migratePlace(raw: unknown, index: number): Place | null {
  const r = asRecord(raw);
  const lat = asNumber(r['latitude'], Number.NaN);
  const lon = asNumber(r['longitude'], Number.NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const name = asString(r['name'], `Local ${index + 1}`);
  return {
    id: asString(r['id'], `local-${index + 1}`),
    name,
    label: asString(r['label'], name),
    latitude: lat,
    longitude: lon,
    timezone: asString(r['timezone'], POMERODE.timezone),
  };
}

/**
 * Lê qualquer coisa que esteja no localStorage e devolve `Settings` válido.
 * Campo faltando, com tipo errado ou de uma versão antiga do schema cai no
 * padrão, sem jogar fora o resto.
 */
export function migrateSettings(raw: unknown): Settings {
  const r = asRecord(raw);
  const defaults = defaultSettings();

  const rawPlaces = Array.isArray(r['places']) ? r['places'] : [];
  const places = rawPlaces
    .map((p, i) => migratePlace(p, i))
    .filter((p): p is Place => p !== null);
  // ids duplicados atrapalham a seleção do local ativo
  const seen = new Set<string>();
  const uniquePlaces = places.filter((p) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    return true;
  });
  const finalPlaces = uniquePlaces.length > 0 ? uniquePlaces : defaults.places;

  const rawRide = asRecord(r['ride']);
  const rawSchedules = Array.isArray(rawRide['schedules']) ? rawRide['schedules'] : null;
  const schedules = rawSchedules
    ? rawSchedules.map((s, i) => migrateSchedule(s, i))
    : structuredCloneSafe(DEFAULT_SCHEDULES);

  const activeCandidate = asString(r['activePlaceId'], finalPlaces[0]!.id);
  const activePlaceId = finalPlaces.some((p) => p.id === activeCandidate)
    ? activeCandidate
    : finalPlaces[0]!.id;

  const ride: RideConfig = {
    schedules: schedules.length > 0 ? schedules : structuredCloneSafe(DEFAULT_SCHEDULES),
    thresholds: migrateThresholds(rawRide['thresholds']),
  };

  return { version: SETTINGS_VERSION, places: finalPlaces, activePlaceId, ride };
}

// --------------------------------------------------------------- persistência

export function loadSettings(storage: Storage = localStorage): Settings {
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings();
    return migrateSettings(JSON.parse(raw));
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(settings: Settings, storage: Storage = localStorage): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // modo privado / cota cheia: segue sem persistir
  }
}

export function activePlace(settings: Settings): Place {
  return settings.places.find((p) => p.id === settings.activePlaceId) ?? settings.places[0]!;
}

export { DEFAULT_RIDE_CONFIG, DEFAULT_SCHEDULES, DEFAULT_THRESHOLDS };
