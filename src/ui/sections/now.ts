import type { Forecast } from '../../api/types';
import { describeWeather } from '../../domain/wmo';
import { kmh, mm, pct, tempC } from '../../format';
import { weatherIcon } from '../icons';
import { esc } from '../html';

export function renderNowSection(forecast: Forecast): string {
  const n = forecast.now;
  const w = describeWeather(n.code);
  const rainNow =
    n.precipMm !== null && n.precipMm > 0 ? ` · ${mm(n.precipMm)} na última hora` : '';

  return `<section aria-labelledby="h-agora">
    <div class="section-head"><h2 id="h-agora">Agora</h2></div>
    <article class="card">
      <div class="now">
        <span class="now-icon">${weatherIcon(w.icon)}</span>
        <div>
          <p class="now-temp">${esc(tempC(n.tempC))}</p>
          <p class="now-cond">${esc(w.text)}${esc(rainNow)}</p>
        </div>
      </div>
      <dl class="metrics">
        <div><dt>Sensação</dt><dd>${esc(tempC(n.feelsC))}</dd></div>
        <div><dt>Umidade</dt><dd>${esc(pct(n.humidityPct))}</dd></div>
        <div><dt>Vento</dt><dd>${esc(kmh(n.windKmh))}</dd></div>
        <div><dt>Rajada</dt><dd>${esc(kmh(n.gustKmh))}</dd></div>
      </dl>
    </article>
  </section>`;
}
