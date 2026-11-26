import { dayLabel, epochDateKey, hourLabel, wall } from '../format';
import type { RideSchedule } from './config';

export interface RideWindow {
  scheduleId: string;
  /** "Manhã" / "Fim de tarde" */
  scheduleLabel: string;
  startEpoch: number;
  endEpoch: number;
  durationHours: number;
  /** data local da saída, "2026-11-26" */
  date: string;
  /** "Hoje 17h", "Amanhã 6h", "Sex 6h" */
  label: string;
}

const DAY_MS = 86_400_000;

/**
 * Gera as próximas saídas a partir das programações, em ordem cronológica.
 * Uma saída que já começou mas ainda não terminou continua na lista — é
 * exatamente a hora em que você está decidindo se vai.
 */
export function nextRides(
  nowEpoch: number,
  schedules: RideSchedule[],
  utcOffsetSeconds: number,
  count = 5,
  horizonDays = 9,
): RideWindow[] {
  const enabled = schedules.filter((s) => s.enabled && s.weekdays.length > 0);
  if (enabled.length === 0) return [];

  // meia-noite local de hoje, em "wall clock" ms
  const nowWall = nowEpoch + utcOffsetSeconds * 1000;
  const todayWallMidnight = Math.floor(nowWall / DAY_MS) * DAY_MS;

  const out: RideWindow[] = [];

  for (let d = 0; d <= horizonDays; d += 1) {
    const wallMidnight = todayWallMidnight + d * DAY_MS;
    const weekday = new Date(wallMidnight).getUTCDay();

    for (const s of enabled) {
      if (!s.weekdays.includes(weekday)) continue;

      const startWall = wallMidnight + (s.startHour * 60 + s.startMinute) * 60_000;
      const startEpoch = startWall - utcOffsetSeconds * 1000;
      const endEpoch = startEpoch + s.durationHours * 3_600_000;
      if (endEpoch <= nowEpoch) continue;

      out.push({
        scheduleId: s.id,
        scheduleLabel: s.label,
        startEpoch,
        endEpoch,
        durationHours: s.durationHours,
        date: epochDateKey(startEpoch, utcOffsetSeconds),
        label: rideLabel(startEpoch, nowEpoch, utcOffsetSeconds),
      });
    }
  }

  out.sort((a, b) => a.startEpoch - b.startEpoch);
  return out.slice(0, count);
}

/** "Hoje 17h", "Amanhã 6h", "Sex 6h30" */
export function rideLabel(
  startEpoch: number,
  nowEpoch: number,
  utcOffsetSeconds: number,
): string {
  const d = wall(startEpoch, utcOffsetSeconds);
  const day = dayLabel(startEpoch, nowEpoch, utcOffsetSeconds);
  return `${day} ${hourLabel(d.getUTCHours(), d.getUTCMinutes())}`;
}

/** "6h–8h" */
export function rideRangeLabel(ride: RideWindow, utcOffsetSeconds: number): string {
  const a = wall(ride.startEpoch, utcOffsetSeconds);
  const b = wall(ride.endEpoch, utcOffsetSeconds);
  return `${hourLabel(a.getUTCHours(), a.getUTCMinutes())}–${hourLabel(
    b.getUTCHours(),
    b.getUTCMinutes(),
  )}`;
}
