import { epochHourLabel, isoHourLabel, kmh, mm, num, pct, tempC, wall } from '../format';
import type { DayPoint, HourPoint } from '../api/types';
import type { Thresholds } from './config';
import type { RideWindow } from './rides';

export type Grade = 'ok' | 'borderline' | 'bad' | 'unknown';

export type CheckId = 'rain' | 'gust' | 'feels' | 'daylight' | 'wet';

export interface Check {
  id: CheckId;
  grade: Grade;
  /** frase técnica pronta, com número e hora */
  reason: string | null;
}

export interface Verdict {
  grade: Grade;
  /** rótulo grande, fixo */
  label: 'Bike!' | 'Bike, na coragem' | 'Buteco!' | 'Sem dados';
  /** rótulo curto dos cartões compactos */
  short: 'Bike' | 'Na coragem' | 'Buteco' | '—';
  /** motivo do pior critério (ou resumo, quando tudo passa) */
  reason: string;
  checks: Check[];
}

/** Só o que a decisão precisa — `Forecast` satisfaz esta forma. */
export interface RideData {
  hourly: HourPoint[];
  daily: DayPoint[];
  utcOffsetSeconds: number;
}

const GRADE_RANK: Record<Grade, number> = { ok: 0, borderline: 1, bad: 2, unknown: 3 };

/** Ordem de prioridade no desempate do motivo. */
const CHECK_PRIORITY: CheckId[] = ['rain', 'gust', 'feels', 'daylight', 'wet'];

const LABELS: Record<Grade, { label: Verdict['label']; short: Verdict['short'] }> = {
  ok: { label: 'Bike!', short: 'Bike' },
  borderline: { label: 'Bike, na coragem', short: 'Na coragem' },
  bad: { label: 'Buteco!', short: 'Buteco' },
  unknown: { label: 'Sem dados', short: '—' },
};

function worst(a: Grade, b: Grade): Grade {
  return GRADE_RANK[b] > GRADE_RANK[a] ? b : a;
}

/** Nota de um valor em que "maior é pior". */
function gradeAbove(value: number, okLimit: number, badLimit: number): Grade {
  if (value < okLimit) return 'ok';
  if (value >= badLimit) return 'bad';
  return 'borderline';
}

function definedNumbers(values: (number | null)[]): number[] {
  return values.filter((v): v is number => v !== null && Number.isFinite(v));
}

/** Hora com o maior valor da métrica dada. */
function peak(
  hours: HourPoint[],
  pick: (h: HourPoint) => number | null,
): { hour: HourPoint; value: number } | null {
  let best: { hour: HourPoint; value: number } | null = null;
  for (const h of hours) {
    const v = pick(h);
    if (v === null || !Number.isFinite(v)) continue;
    if (best === null || v > best.value) best = { hour: h, value: v };
  }
  return best;
}

/** Hora com o menor valor da métrica dada. */
function trough(
  hours: HourPoint[],
  pick: (h: HourPoint) => number | null,
): { hour: HourPoint; value: number } | null {
  let best: { hour: HourPoint; value: number } | null = null;
  for (const h of hours) {
    const v = pick(h);
    if (v === null || !Number.isFinite(v)) continue;
    if (best === null || v < best.value) best = { hour: h, value: v };
  }
  return best;
}

/** Horas cujo início cai dentro de [from, to). */
export function hoursInRange(hourly: HourPoint[], from: number, to: number): HourPoint[] {
  return hourly.filter((h) => h.epoch >= from && h.epoch < to);
}

// ------------------------------------------------------------------ critérios

function checkRain(hours: HourPoint[], t: Thresholds): Check {
  const probs = definedNumbers(hours.map((h) => h.rainProbPct));
  const precips = definedNumbers(hours.map((h) => h.precipMm));
  if (probs.length === 0 && precips.length === 0) {
    return { id: 'rain', grade: 'unknown', reason: null };
  }

  const maxProb = probs.length ? Math.max(...probs) : 0;
  const sumPrecip = precips.reduce((a, b) => a + b, 0);

  const probGrade = gradeAbove(maxProb, t.rainProbOkPct, t.rainProbBadPct);
  const precipGrade = gradeAbove(sumPrecip, t.precipOkMm, t.precipBadMm);
  const grade = worst(probGrade, precipGrade);
  if (grade === 'ok') return { id: 'rain', grade, reason: null };

  const firstWet = hours.find(
    (h) => (h.rainProbPct ?? 0) >= t.rainProbOkPct || (h.precipMm ?? 0) >= 0.1,
  );
  const when = firstWet ? ` a partir das ${isoHourLabel(firstWet.iso)}` : '';

  if (GRADE_RANK[precipGrade] > GRADE_RANK[probGrade]) {
    const heaviest = peak(hours, (h) => h.precipMm);
    const where = heaviest ? `, mais forte às ${isoHourLabel(heaviest.hour.iso)}` : '';
    return { id: 'rain', grade, reason: `${mm(sumPrecip)} de chuva na janela${where}` };
  }

  const volume = sumPrecip >= 0.1 ? ` (${mm(sumPrecip)})` : '';
  return { id: 'rain', grade, reason: `chuva de ${pct(maxProb)}${when}${volume}` };
}

function checkGust(hours: HourPoint[], t: Thresholds): Check {
  const top = peak(hours, (h) => h.gustKmh);
  if (!top) return { id: 'gust', grade: 'unknown', reason: null };

  const grade = gradeAbove(top.value, t.gustOkKmh, t.gustBadKmh);
  if (grade === 'ok') return { id: 'gust', grade, reason: null };
  return {
    id: 'gust',
    grade,
    reason: `rajadas de ${kmh(top.value)} às ${isoHourLabel(top.hour.iso)}`,
  };
}

function checkFeels(hours: HourPoint[], t: Thresholds): Check {
  const hottest = peak(hours, (h) => h.feelsC);
  const coldest = trough(hours, (h) => h.feelsC);
  if (!hottest || !coldest) return { id: 'feels', grade: 'unknown', reason: null };

  const over = hottest.value - t.feelsMaxC;
  const under = t.feelsMinC - coldest.value;

  // o desvio maior manda
  const side =
    over >= under
      ? { excess: over, point: hottest, kind: 'calor' as const }
      : { excess: under, point: coldest, kind: 'frio' as const };

  if (side.excess <= 0) return { id: 'feels', grade: 'ok', reason: null };

  const grade: Grade = side.excess <= t.feelsToleranceC ? 'borderline' : 'bad';
  return {
    id: 'feels',
    grade,
    reason: `${side.kind}: sensação de ${tempC(side.point.value)} às ${isoHourLabel(
      side.point.hour.iso,
    )}`,
  };
}

function checkDaylight(ride: RideWindow, data: RideData, t: Thresholds): Check {
  if (!t.checkDaylight) return { id: 'daylight', grade: 'ok', reason: null };

  const day = data.daily.find((d) => d.date === ride.date);
  if (!day || day.sunriseEpoch === null || day.sunsetEpoch === null) {
    return { id: 'daylight', grade: 'ok', reason: null };
  }

  const off = data.utcOffsetSeconds;
  const darkMs = t.darkBorderlineMinutes * 60_000;

  // ainda escuro no começo da janela
  const beforeSunrise = day.sunriseEpoch - ride.startEpoch;
  if (beforeSunrise > 0) {
    const grade: Grade = beforeSunrise <= darkMs ? 'borderline' : 'bad';
    return {
      id: 'daylight',
      grade,
      reason: `ainda escuro às ${epochHourLabel(ride.startEpoch, off)} (sol nasce ${epochHourLabel(
        day.sunriseEpoch,
        off,
      )})`,
    };
  }

  // escurece antes do fim da janela
  const afterSunset = ride.endEpoch - day.sunsetEpoch;
  if (afterSunset > 0) {
    const grade: Grade = afterSunset <= darkMs ? 'borderline' : 'bad';
    return {
      id: 'daylight',
      grade,
      reason: `escurece antes do fim da janela (sol se põe ${epochHourLabel(
        day.sunsetEpoch,
        off,
      )})`,
    };
  }

  return { id: 'daylight', grade: 'ok', reason: null };
}

function checkWetRoad(ride: RideWindow, data: RideData, t: Thresholds): Check {
  const from = ride.startEpoch - t.wetRoadLookbackHours * 3_600_000;
  const before = hoursInRange(data.hourly, from, ride.startEpoch);
  const precips = definedNumbers(before.map((h) => h.precipMm));
  if (precips.length === 0) return { id: 'wet', grade: 'ok', reason: null };

  const total = precips.reduce((a, b) => a + b, 0);
  const grade = gradeAbove(total, t.wetRoadWarnMm, t.wetRoadBadMm);
  if (grade === 'ok') return { id: 'wet', grade, reason: null };

  const rainy = before.filter((h) => (h.precipMm ?? 0) >= 0.1);
  const allOvernight =
    rainy.length > 0 &&
    rainy.every((h) => {
      const hour = wall(h.epoch, data.utcOffsetSeconds).getUTCHours();
      return hour >= 0 && hour <= 5;
    });
  const when = allOvernight ? 'na madrugada' : `nas ${num(t.wetRoadLookbackHours)}h anteriores`;

  return {
    id: 'wet',
    grade,
    reason: `pista provavelmente molhada: ${mm(total)} de chuva ${when}`,
  };
}

// ------------------------------------------------------------------ agregação

function okSummary(hours: HourPoint[]): string {
  const feels = peak(hours, (h) => h.feelsC);
  const probs = definedNumbers(hours.map((h) => h.rainProbPct));
  const gust = peak(hours, (h) => h.gustKmh);
  const parts: string[] = [];
  if (feels) parts.push(`sensação ${tempC(feels.value)}`);
  if (probs.length) parts.push(`chuva ${pct(Math.max(...probs))}`);
  if (gust) parts.push(`rajadas de ${kmh(gust.value)}`);
  return parts.length ? parts.join(', ') : 'condições dentro dos limites';
}

/**
 * Avalia uma janela de pedal. O pior critério manda; o motivo exibido é o do
 * pior critério, pela ordem de prioridade em caso de empate.
 */
export function evaluateRide(ride: RideWindow, data: RideData, t: Thresholds): Verdict {
  const hours = hoursInRange(data.hourly, ride.startEpoch, ride.endEpoch);
  const expected = Math.max(1, Math.round(ride.durationHours));

  if (hours.length < expected) {
    const last = data.hourly[data.hourly.length - 1];
    const beyond = last !== undefined && ride.startEpoch > last.epoch;
    return {
      grade: 'unknown',
      ...LABELS.unknown,
      reason: beyond
        ? 'janela além do horizonte da previsão'
        : 'sem dados horários completos para essa janela',
      checks: [],
    };
  }

  const checks: Check[] = [
    checkRain(hours, t),
    checkGust(hours, t),
    checkFeels(hours, t),
    checkDaylight(ride, data, t),
    checkWetRoad(ride, data, t),
  ];

  // critério sem dado não derruba o veredito; só não opina.
  const graded = checks.filter((c) => c.grade !== 'unknown');
  if (graded.length === 0) {
    return {
      grade: 'unknown',
      ...LABELS.unknown,
      reason: 'sem dados horários completos para essa janela',
      checks,
    };
  }

  const grade = graded.reduce<Grade>((acc, c) => worst(acc, c.grade), 'ok');

  if (grade === 'ok') {
    return { grade, ...LABELS.ok, reason: okSummary(hours), checks };
  }

  const drivers = graded.filter((c) => c.grade === grade && c.reason);
  drivers.sort((a, b) => CHECK_PRIORITY.indexOf(a.id) - CHECK_PRIORITY.indexOf(b.id));
  const reason = drivers[0]?.reason ?? okSummary(hours);

  return { grade, ...LABELS[grade], reason, checks };
}

export interface RideVerdict {
  ride: RideWindow;
  verdict: Verdict;
}

export function evaluateRides(
  rides: RideWindow[],
  data: RideData,
  t: Thresholds,
): RideVerdict[] {
  return rides.map((ride) => ({ ride, verdict: evaluateRide(ride, data, t) }));
}
