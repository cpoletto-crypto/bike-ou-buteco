import type { Forecast, HourPoint } from '../../api/types';
import type { RideWindow } from '../../domain/rides';
import { num } from '../../format';
import { chartWidth, renderRainChart } from '../charts/rainChart';
import { esc } from '../html';

export type HourlyRange = 24 | 48;

/** As próximas `count` horas a partir da hora corrente (inclusive). */
export function upcomingHours(forecast: Forecast, nowEpoch: number, count = 48): HourPoint[] {
  const currentHourStart = nowEpoch - (nowEpoch % 3_600_000);
  return forecast.hourly.filter((h) => h.epoch >= currentHourStart).slice(0, count);
}

function rangeToggle(range: HourlyRange): string {
  return `<div class="toggle" role="group" aria-label="Período do gráfico">
    ${([24, 48] as HourlyRange[])
      .map(
        (r) =>
          `<button type="button" data-range="${r}" aria-pressed="${
            r === range ? 'true' : 'false'
          }">${r}h</button>`,
      )
      .join('')}
  </div>`;
}

export function renderHourlySection(
  forecast: Forecast,
  rides: RideWindow[],
  nowEpoch: number,
  range: HourlyRange = 48,
): string {
  const hours = upcomingHours(forecast, nowEpoch, range);
  const total = hours.reduce((a, h) => a + (h.precipMm ?? 0), 0);
  const note = total > 0 ? `${num(total, 1)} mm no total` : 'sem chuva prevista';

  return `<section aria-labelledby="h-chuva">
    <div class="section-head">
      <h2 id="h-chuva">Chuva hora a hora</h2>
      ${rangeToggle(range)}
    </div>
    <article class="card chart-card">
      <p class="chart-legend">
        <span><i class="swatch" style="background: var(--rain)"></i>chuva (mm)</span>
        <span><i class="swatch line" style="background: var(--prob)"></i>probabilidade (%)</span>
        <span><i class="swatch" style="background: var(--window)"></i>janela de pedal</span>
        <span class="chart-total">${esc(note)}</span>
      </p>
      <div class="chart-scroll" style="--chart-w: ${chartWidth(hours.length)}px">
        ${renderRainChart({ hours, rides })}
      </div>
    </article>
  </section>`;
}
