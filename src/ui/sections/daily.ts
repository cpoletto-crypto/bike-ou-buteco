import type { DayPoint, Forecast } from '../../api/types';
import { describeWeather } from '../../domain/wmo';
import {
  dayLabel,
  dayMonthLabel,
  epochDateKey,
  epochHourLabel,
  mm,
  num,
  pct,
  tempC,
} from '../../format';
import { weatherIcon } from '../icons';
import { esc } from '../html';

/** Descarta os dias de `past_days`, que só servem à checagem de pista molhada. */
export function futureDays(forecast: Forecast, nowEpoch: number): DayPoint[] {
  const today = epochDateKey(nowEpoch, forecast.utcOffsetSeconds);
  return forecast.daily.filter((d) => d.date >= today);
}

function row(day: DayPoint, nowEpoch: number, off: number): string {
  const w = describeWeather(day.code);
  const sun =
    day.sunriseEpoch !== null && day.sunsetEpoch !== null
      ? `${epochHourLabel(day.sunriseEpoch, off)}–${epochHourLabel(day.sunsetEpoch, off)}`
      : '—';
  const rain = (day.precipSumMm ?? 0) > 0 ? mm(day.precipSumMm) : '0 mm';

  return `<div class="day">
    <span class="day-name">${esc(dayLabel(day.epoch, nowEpoch, off))}
      <small class="day-date">${esc(dayMonthLabel(day.epoch, off))}</small>
    </span>
    <span class="day-icon" title="${esc(w.text)}">${weatherIcon(w.icon)}</span>
    <span class="day-facts">
      <span>${esc(rain)}</span>
      <span>${esc(pct(day.rainProbMaxPct))}</span>
      <span>☀ ${esc(sun)}</span>
      <span>UV ${esc(day.uvMax === null ? '—' : num(day.uvMax))}</span>
    </span>
    <span class="day-temps">${esc(tempC(day.maxC))} <span class="min">${esc(
      tempC(day.minC),
    )}</span></span>
  </div>`;
}

export function renderDailySection(forecast: Forecast, nowEpoch: number): string {
  const days = futureDays(forecast, nowEpoch);
  const off = forecast.utcOffsetSeconds;

  return `<section aria-labelledby="h-dias">
    <div class="section-head">
      <h2 id="h-dias">Próximos ${days.length} dias</h2>
      <span class="section-note">máx/mín · chuva · prob. · sol · UV</span>
    </div>
    <article class="card days">${days.map((d) => row(d, nowEpoch, off)).join('')}</article>
  </section>`;
}
