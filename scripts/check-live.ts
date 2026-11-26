/**
 * Verificação com dados reais: bate no Open-Meteo com as coordenadas de
 * Pomerode e confere se os campos chegam como o app espera — fuso certo,
 * `past_days` presente, nascer/pôr do sol coerentes — e imprime os vereditos
 * que o app mostraria agora.
 *
 *   npx esbuild scripts/check-live.ts --bundle --platform=node --format=esm \
 *     --outfile=<tmp>/check.mjs && node <tmp>/check.mjs
 */
import { buildForecastUrl, normalizeForecast } from '../src/api/forecast';
import type { RawForecastResponse } from '../src/api/types';
import { DEFAULT_SCHEDULES, DEFAULT_THRESHOLDS } from '../src/domain/config';
import { nextRides, rideRangeLabel } from '../src/domain/rides';
import { evaluateRides } from '../src/domain/verdict';
import { describeWeather } from '../src/domain/wmo';
import { epochHourLabel, kmh, mm, pct, tempC } from '../src/format';
import { POMERODE } from '../src/state/settings';

const checks: Array<{ ok: boolean; text: string }> = [];
function check(ok: boolean, text: string): void {
  checks.push({ ok, text });
  console.log(`${ok ? '  ok  ' : ' FALHA'} ${text}`);
}

/** Hora local em São Paulo conforme o ICU do Node, para conferir nosso cálculo. */
function intlLocal(epoch: number): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(epoch));
}

const url = buildForecastUrl({
  latitude: POMERODE.latitude,
  longitude: POMERODE.longitude,
  timezone: POMERODE.timezone,
});

console.log('Local    :', POMERODE.label);
console.log('URL      :', url);
console.log();

const res = await fetch(url, { headers: { Accept: 'application/json' } });
console.log('HTTP     :', res.status, res.statusText);
if (!res.ok) {
  console.error(await res.text());
  process.exit(1);
}
const raw = (await res.json()) as RawForecastResponse;
const f = normalizeForecast(raw);

console.log();
console.log('--- fuso ---------------------------------------------------------');
console.log('timezone            :', raw.timezone, `(${raw.timezone_abbreviation})`);
console.log('utc_offset_seconds  :', raw.utc_offset_seconds, `= ${raw.utc_offset_seconds / 3600}h`);
check(raw.timezone === 'America/Sao_Paulo', 'timezone devolvido é America/Sao_Paulo');
check(raw.utc_offset_seconds === -10800, 'offset é -3h (horário de Brasília)');

console.log();
console.log('--- past_days ----------------------------------------------------');
const firstHour = f.hourly[0]!;
const lastHour = f.hourly[f.hourly.length - 1]!;
console.log('primeira hora       :', firstHour.iso);
console.log('última hora         :', lastHour.iso);
console.log('total de horas      :', f.hourly.length, '(esperado 192 = 1 dia passado + 7)');
console.log('dias                :', f.daily.map((d) => d.date).join(' '));
const todayLocal = intlLocal(Date.now()).slice(0, 10);
check(f.hourly.length === 192, 'hourly tem 192 pontos (past_days=1 + forecast_days=7)');
check(firstHour.iso < todayLocal, `primeira hora (${firstHour.iso}) é de ontem — past_days chegou`);
check(f.daily.length === 8, 'daily tem 8 dias (ontem + 7)');
check(f.daily[0]!.date < todayLocal, 'primeiro dia do daily é ontem');

console.log();
console.log('--- conversão de horário ------------------------------------------');
console.log('current.time (API)  :', raw.current.time);
console.log('epoch calculado     :', f.now.epoch);
console.log('= em São Paulo (ICU):', intlLocal(f.now.epoch));
console.log('agora (relógio)     :', intlLocal(Date.now()));
check(
  intlLocal(f.now.epoch).slice(0, 16).replace(' ', 'T') === raw.current.time.slice(0, 16),
  'nosso epoch bate com o horário local que o ICU calcula',
);
const driftMin = Math.abs(Date.now() - f.now.epoch) / 60_000;
check(driftMin < 90, `"current" está a ${driftMin.toFixed(0)} min do relógio (< 90)`);

console.log();
console.log('--- nascer e pôr do sol -------------------------------------------');
for (const d of f.daily.slice(0, 4)) {
  const dayLen =
    d.sunriseEpoch !== null && d.sunsetEpoch !== null
      ? (d.sunsetEpoch - d.sunriseEpoch) / 3_600_000
      : 0;
  console.log(
    `${d.date}  nascer ${epochHourLabel(d.sunriseEpoch!, f.utcOffsetSeconds).padEnd(6)}` +
      `pôr ${epochHourLabel(d.sunsetEpoch!, f.utcOffsetSeconds).padEnd(7)}` +
      `dia de ${dayLen.toFixed(2)} h   UV máx ${d.uvMax}`,
  );
}
const sample = f.daily[1]!;
const sunriseHour = (sample.sunriseEpoch! - sample.epoch) / 3_600_000;
const sunsetHour = (sample.sunsetEpoch! - sample.epoch) / 3_600_000;
check(sunriseHour > 4 && sunriseHour < 7, `nascer do sol às ${sunriseHour.toFixed(2)}h (4h–7h)`);
check(sunsetHour > 18.5 && sunsetHour < 21, `pôr do sol às ${sunsetHour.toFixed(2)}h (18h30–21h)`);
check(sunsetHour - sunriseHour > 12, 'dia tem mais de 12h — coerente com novembro no sul');

console.log();
console.log('--- campos pedidos -------------------------------------------------');
const hourlyKeys = Object.keys(raw.hourly);
const dailyKeys = Object.keys(raw.daily);
const currentKeys = Object.keys(raw.current);
console.log('current :', currentKeys.join(', '));
console.log('hourly  :', hourlyKeys.join(', '));
console.log('daily   :', dailyKeys.join(', '));
for (const k of [
  'temperature_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'uv_index',
]) {
  check(hourlyKeys.includes(k), `hourly.${k} presente`);
}
for (const k of [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'precipitation_sum',
  'precipitation_probability_max',
  'sunrise',
  'sunset',
  'uv_index_max',
]) {
  check(dailyKeys.includes(k), `daily.${k} presente`);
}
const nullHours = f.hourly.filter((h) => h.feelsC === null || h.gustKmh === null).length;
check(nullHours === 0, `nenhuma hora com sensação/rajada nula (${nullHours})`);

console.log();
console.log('--- agora ----------------------------------------------------------');
const w = describeWeather(f.now.code);
console.log(
  `${tempC(f.now.tempC)} (sensação ${tempC(f.now.feelsC)}) · ${w.text} [code ${f.now.code}] · ` +
    `umidade ${pct(f.now.humidityPct)} · vento ${kmh(f.now.windKmh)} · rajada ${kmh(f.now.gustKmh)}`,
);
check(w.text !== 'Sem dados', 'weather_code mapeado para texto em português');

console.log();
console.log('--- vereditos que o app mostraria agora -----------------------------');
const now = Date.now();
const rides = nextRides(now, DEFAULT_SCHEDULES, f.utcOffsetSeconds, 5);
const verdicts = evaluateRides(rides, f, DEFAULT_THRESHOLDS);
for (const { ride, verdict } of verdicts) {
  console.log(
    `${ride.label.padEnd(11)} ${rideRangeLabel(ride, f.utcOffsetSeconds).padEnd(11)} ` +
      `${verdict.label.padEnd(18)} ${verdict.reason}`,
  );
}
check(verdicts.length === 5, 'cinco saídas avaliadas');
check(
  verdicts.every((v) => v.verdict.grade !== 'unknown'),
  'todas as janelas caem dentro do horizonte da previsão',
);

console.log();
console.log('--- chuva nas próximas 48h ------------------------------------------');
const next48 = f.hourly.filter((h) => h.epoch >= now - 3_600_000).slice(0, 48);
const total = next48.reduce((a, h) => a + (h.precipMm ?? 0), 0);
const maxProb = Math.max(...next48.map((h) => h.rainProbPct ?? 0));
console.log(`total ${mm(total)} · probabilidade máxima ${pct(maxProb)}`);
console.log(
  next48
    .filter((h) => (h.precipMm ?? 0) > 0)
    .map((h) => `${h.iso.slice(5, 16)} ${mm(h.precipMm)}`)
    .join('  ') || 'sem chuva prevista',
);
check(next48.length === 48, '48 horas disponíveis à frente');

console.log();
const failed = checks.filter((c) => !c.ok);
console.log(`${checks.length - failed.length}/${checks.length} verificações passaram`);
if (failed.length > 0) {
  for (const f2 of failed) console.log(' FALHA:', f2.text);
  process.exit(1);
}
