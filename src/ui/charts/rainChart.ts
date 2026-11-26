import type { HourPoint } from '../../api/types';
import type { RideWindow } from '../../domain/rides';
import { isoHourLabel, num } from '../../format';
import { esc } from '../html';

const H = 190;
const PAD = { top: 22, right: 34, bottom: 28, left: 30 };
const PLOT_H = H - PAD.top - PAD.bottom;
/**
 * Largura por hora: o bastante para a barra e o rótulo de 6 em 6 horas.
 * Com 12 px as 48h dão 640 px — cabem inteiras na largura máxima do app,
 * então no desktop o gráfico não rola; no celular, rola.
 */
const HOUR_SLOT = 12;

/**
 * Largura do gráfico em px. No celular o SVG rola na horizontal; em tela
 * larga o CSS estica para 100% (`width: max(100%, var(--chart-w))`).
 */
export function chartWidth(hourCount: number): number {
  return PAD.left + PAD.right + Math.max(1, hourCount) * HOUR_SLOT;
}

interface Run {
  from: number;
  to: number;
}

/** Sequências de horas com chuva (>= 0,1 mm), para marcar início e fim. */
export function rainRuns(hours: HourPoint[], minMm = 0.1): Run[] {
  const runs: Run[] = [];
  let start: number | null = null;
  hours.forEach((h, i) => {
    const wet = (h.precipMm ?? 0) >= minMm;
    if (wet && start === null) start = i;
    if (!wet && start !== null) {
      runs.push({ from: start, to: i });
      start = null;
    }
  });
  if (start !== null) runs.push({ from: start, to: hours.length });
  return runs;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function niceMax(value: number): number {
  if (value <= 1) return 1;
  if (value <= 2) return 2;
  if (value <= 5) return 5;
  if (value <= 10) return 10;
  return Math.ceil(value / 10) * 10;
}

export interface RainChartInput {
  /** horas já recortadas (as próximas 48, por exemplo) */
  hours: HourPoint[];
  /** janelas de pedal a sombrear */
  rides: RideWindow[];
}

/** Barras de precipitação (mm) + linha de probabilidade (%), em SVG próprio. */
export function renderRainChart({ hours, rides }: RainChartInput): string {
  if (hours.length === 0) {
    return '<p class="chart-empty">Sem dados horários para as próximas 48h.</p>';
  }

  const n = hours.length;
  const W = chartWidth(n);
  const PLOT_W = W - PAD.left - PAD.right;
  const slot = PLOT_W / n;
  const x = (i: number) => PAD.left + i * slot;
  const cx = (i: number) => PAD.left + (i + 0.5) * slot;

  const maxMm = niceMax(Math.max(...hours.map((h) => h.precipMm ?? 0)));
  const yMm = (mmValue: number) => PAD.top + PLOT_H - (mmValue / maxMm) * PLOT_H;
  const yPct = (p: number) => PAD.top + PLOT_H - (p / 100) * PLOT_H;

  const parts: string[] = [];

  // --------------------------------------------------- janelas de pedal
  for (const ride of rides) {
    const from = hours.findIndex((h) => h.epoch + 3_600_000 > ride.startEpoch);
    if (from < 0) continue;
    const toIdx = hours.findIndex((h) => h.epoch >= ride.endEpoch);
    const to = toIdx < 0 ? n : toIdx;
    if (to <= from) continue;
    parts.push(
      `<rect x="${x(from).toFixed(1)}" y="${PAD.top}" width="${((to - from) * slot).toFixed(1)}" height="${PLOT_H}" fill="var(--window)"/>`,
      `<text x="${(x(from) + 3).toFixed(1)}" y="${PAD.top + 10}" class="c-window-label">${esc(
        ride.label,
      )}</text>`,
    );
  }

  // ------------------------------------------------------------ grade
  for (const p of [0, 50, 100]) {
    const y = yPct(p).toFixed(1);
    parts.push(
      `<line x1="${PAD.left}" y1="${y}" x2="${W - PAD.right}" y2="${y}" class="c-grid"/>`,
      `<text x="${W - PAD.right + 4}" y="${y}" class="c-axis c-axis-prob" dominant-baseline="middle">${p}%</text>`,
    );
  }
  for (const v of [maxMm, maxMm / 2]) {
    parts.push(
      `<text x="${PAD.left - 5}" y="${yMm(v).toFixed(1)}" class="c-axis c-axis-mm" text-anchor="end" dominant-baseline="middle">${num(
        v,
        maxMm <= 2 ? 1 : 0,
      )}</text>`,
    );
  }
  parts.push(
    `<text x="${PAD.left - 5}" y="${PAD.top - 8}" class="c-axis c-axis-mm" text-anchor="end">mm</text>`,
  );

  // ----------------------------------------------- faixas de chuva (início/fim)
  for (const run of rainRuns(hours)) {
    const from = hours[run.from]!;
    const to = hours[Math.min(run.to, n - 1)]!;
    const label =
      run.to >= n
        ? `${isoHourLabel(from.iso)} →`
        : `${isoHourLabel(from.iso)} → ${isoHourLabel(to.iso)}`;
    parts.push(
      `<line x1="${x(run.from).toFixed(1)}" y1="${PAD.top}" x2="${x(run.from).toFixed(1)}" y2="${
        PAD.top + PLOT_H
      }" class="c-edge"/>`,
      `<line x1="${x(run.to).toFixed(1)}" y1="${PAD.top}" x2="${x(run.to).toFixed(1)}" y2="${
        PAD.top + PLOT_H
      }" class="c-edge"/>`,
      `<text x="${clamp(
        cx((run.from + run.to) / 2 - 0.5),
        PAD.left + 34,
        W - PAD.right - 30,
      ).toFixed(1)}" y="${
        PAD.top - 7
      }" class="c-run-label" text-anchor="middle">${esc(label)}</text>`,
    );
  }

  // ------------------------------------------------------------- barras
  const barW = Math.max(2, slot * 0.62);
  for (let i = 0; i < n; i += 1) {
    const h = hours[i]!;
    const v = h.precipMm ?? 0;
    if (v <= 0) continue;
    const y = yMm(v);
    const height = Math.max(1.5, PAD.top + PLOT_H - y);
    parts.push(
      `<rect x="${(cx(i) - barW / 2).toFixed(1)}" y="${(PAD.top + PLOT_H - height).toFixed(
        1,
      )}" width="${barW.toFixed(1)}" height="${height.toFixed(1)}" rx="1.5" fill="var(--rain)"/>`,
    );
  }

  // -------------------------------------------------- linha de probabilidade
  const probPoints = hours
    .map((h, i) => (h.rainProbPct === null ? null : `${cx(i).toFixed(1)},${yPct(h.rainProbPct).toFixed(1)}`))
    .filter((p): p is string => p !== null);
  if (probPoints.length > 1) {
    parts.push(`<polyline points="${probPoints.join(' ')}" class="c-prob"/>`);
  }

  // ------------------------------------------------------- eixo de horas
  let lastDay = '';
  for (let i = 0; i < n; i += 1) {
    const h = hours[i]!;
    const hour = Number(h.iso.slice(11, 13));
    const day = h.iso.slice(0, 10);
    if (day !== lastDay && i > 0) {
      parts.push(
        `<line x1="${x(i).toFixed(1)}" y1="${PAD.top}" x2="${x(i).toFixed(1)}" y2="${
          PAD.top + PLOT_H + 6
        }" class="c-daybreak"/>`,
      );
    }
    lastDay = day;
    if (hour % 6 !== 0) continue;
    parts.push(
      `<text x="${cx(i).toFixed(1)}" y="${H - 10}" class="c-axis" text-anchor="middle">${esc(
        isoHourLabel(h.iso),
      )}</text>`,
    );
  }

  // linha de base
  parts.push(
    `<line x1="${PAD.left}" y1="${PAD.top + PLOT_H}" x2="${W - PAD.right}" y2="${
      PAD.top + PLOT_H
    }" class="c-base"/>`,
  );

  const totalMm = hours.reduce((a, h) => a + (h.precipMm ?? 0), 0);
  const maxProb = Math.max(0, ...hours.map((h) => h.rainProbPct ?? 0));
  const label =
    `Chuva hora a hora das próximas ${n}h: ${num(totalMm, 1)} mm no total, ` +
    `probabilidade máxima de ${num(maxProb)}%. Barras em milímetros, linha em probabilidade.`;

  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${parts.join('')}</svg>`;
}
