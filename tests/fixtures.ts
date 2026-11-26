import { localIsoToEpoch } from '../src/api/forecast';
import type { DayPoint, HourPoint } from '../src/api/types';
import type { RideWindow } from '../src/domain/rides';
import type { RideData } from '../src/domain/verdict';

/** America/Sao_Paulo */
export const OFFSET = -3 * 3600;

export interface HourSpec {
  temp?: number;
  feels?: number;
  prob?: number;
  precip?: number;
  wind?: number;
  gust?: number;
  uv?: number;
}

const GOOD: Required<HourSpec> = {
  temp: 23,
  feels: 21,
  prob: 5,
  precip: 0,
  wind: 10,
  gust: 18,
  uv: 3,
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function hourPoint(date: string, hour: number, spec: HourSpec = {}): HourPoint {
  const s = { ...GOOD, ...spec };
  const iso = `${date}T${pad(hour)}:00`;
  return {
    iso,
    epoch: localIsoToEpoch(iso, OFFSET),
    tempC: s.temp,
    feelsC: s.feels,
    rainProbPct: s.prob,
    precipMm: s.precip,
    code: s.precip > 0 ? 61 : 1,
    windKmh: s.wind,
    gustKmh: s.gust,
    uv: s.uv,
  };
}

/** 24 horas por dia, com um ajuste opcional por hora. */
export function buildHourly(
  dates: string[],
  spec: (date: string, hour: number) => HourSpec = () => ({}),
): HourPoint[] {
  const out: HourPoint[] = [];
  for (const date of dates) {
    for (let h = 0; h < 24; h += 1) out.push(hourPoint(date, h, spec(date, h)));
  }
  return out;
}

export interface DaySpec {
  sunrise?: string;
  sunset?: string;
}

export function buildDaily(dates: string[], spec: (date: string) => DaySpec = () => ({})): DayPoint[] {
  return dates.map((date) => {
    const { sunrise = '05:15', sunset = '19:50' } = spec(date);
    const sunriseIso = `${date}T${sunrise}`;
    const sunsetIso = `${date}T${sunset}`;
    return {
      date,
      epoch: localIsoToEpoch(`${date}T00:00`, OFFSET),
      code: 1,
      maxC: 28,
      minC: 17,
      precipSumMm: 0,
      rainProbMaxPct: 10,
      sunriseIso,
      sunriseEpoch: localIsoToEpoch(sunriseIso, OFFSET),
      sunsetIso,
      sunsetEpoch: localIsoToEpoch(sunsetIso, OFFSET),
      uvMax: 9,
    };
  });
}

export function makeData(
  dates: string[],
  hourSpec: (date: string, hour: number) => HourSpec = () => ({}),
  daySpec: (date: string) => DaySpec = () => ({}),
): RideData {
  return {
    hourly: buildHourly(dates, hourSpec),
    daily: buildDaily(dates, daySpec),
    utcOffsetSeconds: OFFSET,
  };
}

export function makeRide(
  date: string,
  startHour: number,
  durationHours = 2,
  label = 'Manhã',
): RideWindow {
  const startEpoch = localIsoToEpoch(`${date}T${pad(startHour)}:00`, OFFSET);
  return {
    scheduleId: 'teste',
    scheduleLabel: label,
    startEpoch,
    endEpoch: startEpoch + durationHours * 3_600_000,
    durationHours,
    date,
    label: `${date} ${startHour}h`,
  };
}
