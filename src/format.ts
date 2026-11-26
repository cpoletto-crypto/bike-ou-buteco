/**
 * Formatação pt-BR, pura (sem DOM, sem Intl) para dar resultado idêntico
 * em qualquer ambiente — inclusive nos testes.
 *
 * Todos os horários são do fuso do local, representados pelo truque do
 * "wall clock": epoch + utcOffsetSeconds, lido com os métodos getUTC*.
 */

export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
export const WEEKDAYS_LONG = [
  'domingo',
  'segunda',
  'terça',
  'quarta',
  'quinta',
  'sexta',
  'sábado',
] as const;
export const MONTHS_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const;

/** Data "de parede" do local: use só os métodos getUTC* nela. */
export function wall(epoch: number, utcOffsetSeconds: number): Date {
  return new Date(epoch + utcOffsetSeconds * 1000);
}

/** "17h", "6h30", "6h05" */
export function hourLabel(hour: number, minute = 0): string {
  return minute === 0 ? `${hour}h` : `${hour}h${String(minute).padStart(2, '0')}`;
}

/** "2026-11-26T17:00" → "17h" */
export function isoHourLabel(iso: string): string {
  const h = Number(iso.slice(11, 13));
  const m = Number(iso.slice(14, 16));
  return hourLabel(h, m);
}

export function epochHourLabel(epoch: number, utcOffsetSeconds: number): string {
  const d = wall(epoch, utcOffsetSeconds);
  return hourLabel(d.getUTCHours(), d.getUTCMinutes());
}

/** "2026-11-26" no fuso do local */
export function epochDateKey(epoch: number, utcOffsetSeconds: number): string {
  return wall(epoch, utcOffsetSeconds).toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado, no fuso do local */
export function epochWeekday(epoch: number, utcOffsetSeconds: number): number {
  return wall(epoch, utcOffsetSeconds).getUTCDay();
}

/** "Hoje", "Amanhã", "Sex" */
export function dayLabel(epoch: number, nowEpoch: number, utcOffsetSeconds: number): string {
  const day = epochDateKey(epoch, utcOffsetSeconds);
  const today = epochDateKey(nowEpoch, utcOffsetSeconds);
  if (day === today) return 'Hoje';
  if (day === epochDateKey(nowEpoch + 86_400_000, utcOffsetSeconds)) return 'Amanhã';
  return WEEKDAYS_SHORT[epochWeekday(epoch, utcOffsetSeconds)] ?? '';
}

/** "26 nov" */
export function dayMonthLabel(epoch: number, utcOffsetSeconds: number): string {
  const d = wall(epoch, utcOffsetSeconds);
  return `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()] ?? ''}`;
}

// ------------------------------------------------------------------- números

/** 21,4 — vírgula decimal, sem zeros à direita desnecessários */
export function num(value: number, digits = 0): string {
  const fixed = value.toFixed(digits);
  return digits > 0 ? fixed.replace('.', ',') : fixed;
}

export function tempC(value: number | null, digits = 0): string {
  return value === null ? '—' : `${num(value, digits)} °C`;
}

export function mm(value: number | null): string {
  if (value === null) return '—';
  // abaixo de 10 mm a casa decimal importa; acima, não — e valor redondo
  // não ganha ",0"
  const rounded = Math.round(value * 10) / 10;
  const digits = Number.isInteger(rounded) || rounded >= 10 ? 0 : 1;
  return `${num(rounded, digits)} mm`;
}

export function kmh(value: number | null): string {
  return value === null ? '—' : `${num(value)} km/h`;
}

export function pct(value: number | null): string {
  return value === null ? '—' : `${num(value)}%`;
}
