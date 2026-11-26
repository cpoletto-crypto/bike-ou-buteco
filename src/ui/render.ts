import type { Forecast } from '../api/types';
import type { RideWindow } from '../domain/rides';
import type { RideVerdict } from '../domain/verdict';
import type { Settings } from '../state/settings';
import { epochHourLabel } from '../format';
import { BRAND_MARK, uiIcon } from './icons';
import { esc } from './html';
import { renderVerdictSection } from './sections/verdict';
import { renderNowSection } from './sections/now';
import { renderHourlySection, type HourlyRange } from './sections/hourly';
import { renderDailySection } from './sections/daily';

export interface ViewModel {
  settings: Settings;
  forecast: Forecast | null;
  rides: RideWindow[];
  verdicts: RideVerdict[];
  nowEpoch: number;
  /** quantas horas o gráfico de chuva mostra */
  hourlyRange: HourlyRange;
  loading: boolean;
  /** última tentativa de rede falhou (estamos mostrando cache) */
  networkFailed: boolean;
  errorMessage: string | null;
}

export function renderApp(root: HTMLElement, vm: ViewModel): void {
  if (!vm.forecast) {
    root.innerHTML = vm.loading
      ? '<p class="boot">Buscando a previsão…</p>'
      : `<p class="boot">${esc(
          vm.errorMessage ?? 'Não foi possível carregar a previsão. Tente atualizar.',
        )}</p>`;
    return;
  }

  const f = vm.forecast;
  root.innerHTML = [
    renderVerdictSection(vm.verdicts, f.utcOffsetSeconds),
    renderNowSection(f),
    renderHourlySection(f, vm.rides, vm.nowEpoch, vm.hourlyRange),
    renderDailySection(f, vm.nowEpoch),
  ].join('');
}

export function renderStatus(el: HTMLElement, vm: ViewModel): void {
  if (!vm.forecast) {
    el.innerHTML = vm.loading ? '<span>Buscando…</span>' : '';
    return;
  }

  const f = vm.forecast;
  const updated = epochHourLabel(f.fetchedAt, f.utcOffsetSeconds);
  const ageMin = Math.floor((vm.nowEpoch - f.fetchedAt) / 60_000);
  const parts: string[] = [`<span>Atualizado às ${esc(updated)}</span>`];

  if (vm.loading) {
    parts.push('<span>Atualizando…</span>');
  } else if (vm.networkFailed) {
    parts.push(
      `<span class="warn">${uiIcon('offline')} dado offline${
        ageMin >= 1 ? ` de ${esc(String(ageMin))} min atrás` : ''
      }</span>`,
    );
  } else if (ageMin >= 60) {
    parts.push(
      `<span class="warn">${uiIcon('offline')} dado de ${esc(
        String(Math.floor(ageMin / 60)),
      )} h atrás</span>`,
    );
  }

  parts.push(
    `<span>Dados: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a></span>`,
  );
  el.innerHTML = parts.join('');
}

/** Preenche o seletor de locais da barra de cima. */
export function renderPlaceSelect(select: HTMLSelectElement, settings: Settings): void {
  select.innerHTML = settings.places
    .map(
      (p) =>
        `<option value="${esc(p.id)}" ${
          p.id === settings.activePlaceId ? 'selected' : ''
        }>${esc(p.name)}</option>`,
    )
    .join('');
}

/** Ícones estáticos do shell (marca e botões). */
export function renderShellIcons(container: ParentNode): void {
  const mark = container.querySelector('.brand-mark');
  if (mark) mark.innerHTML = BRAND_MARK;
  container.querySelectorAll<HTMLElement>('.icon[data-icon]').forEach((el) => {
    el.innerHTML = uiIcon(el.dataset['icon'] ?? '');
  });
}
