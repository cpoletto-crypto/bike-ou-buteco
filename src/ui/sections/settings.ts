import type { RideSchedule, Thresholds } from '../../domain/config';
import type { Place, Settings } from '../../state/settings';
import type { PlaceSuggestion } from '../../api/types';
import { num } from '../../format';
import { uiIcon } from '../icons';
import { esc } from '../html';

const WEEKDAY_BOXES = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

function numberField(
  key: keyof Thresholds,
  label: string,
  value: number,
  attrs: { min?: number; max?: number; step?: number; hint?: string; unit?: string } = {},
): string {
  const { min = 0, max = 200, step = 1, hint, unit } = attrs;
  return `<label class="field">
    <span>${esc(label)}${unit ? ` <small>${esc(unit)}</small>` : ''}${
      hint ? `<small>${esc(hint)}</small>` : ''
    }</span>
    <input type="number" inputmode="decimal" data-th="${esc(key)}" value="${esc(
      num(value, Number.isInteger(value) ? 0 : 1).replace(',', '.'),
    )}" min="${min}" max="${max}" step="${step}" />
  </label>`;
}

function scheduleBlock(s: RideSchedule): string {
  const time = `${String(s.startHour).padStart(2, '0')}:${String(s.startMinute).padStart(2, '0')}`;
  const days = WEEKDAY_BOXES.map(
    (name, i) => `<label class="weekday">
      <input type="checkbox" data-sched="${esc(s.id)}" data-weekday="${i}" ${
        s.weekdays.includes(i) ? 'checked' : ''
      } />
      <span>${esc(name)}</span>
    </label>`,
  ).join('');

  return `<div class="schedule">
    <p class="schedule-title">
      <span>${esc(s.label)}</span>
      <label class="field" style="padding:0">
        <span class="sr-only">Ativar ${esc(s.label)}</span>
        <input type="checkbox" data-sched="${esc(s.id)}" data-field="enabled" ${
          s.enabled ? 'checked' : ''
        } />
      </label>
    </p>
    <label class="field">
      <span>Começa às</span>
      <input type="time" data-sched="${esc(s.id)}" data-field="start" value="${esc(time)}" />
    </label>
    <label class="field">
      <span>Duração <small>horas</small></span>
      <input type="number" data-sched="${esc(s.id)}" data-field="durationHours" value="${esc(
        String(s.durationHours),
      )}" min="1" max="12" step="1" />
    </label>
    <div class="weekdays">${days}</div>
  </div>`;
}

function placeRow(p: Place, active: boolean, canRemove: boolean): string {
  return `<li class="place-row">
    <span class="name">
      ${esc(p.name)}${active ? ' <span class="active-tag">ativo</span>' : ''}
      <small>${esc(p.label)}</small>
    </span>
    <button type="button" class="btn small ghost" data-place-move="up" data-place="${esc(
      p.id,
    )}" title="Subir"><span class="sr-only">Subir</span>${uiIcon('up')}</button>
    <button type="button" class="btn small ghost" data-place-move="down" data-place="${esc(
      p.id,
    )}" title="Descer"><span class="sr-only">Descer</span>${uiIcon('down')}</button>
    ${
      canRemove
        ? `<button type="button" class="btn small danger" data-place-remove="${esc(
            p.id,
          )}" title="Remover"><span class="sr-only">Remover</span>${uiIcon('trash')}</button>`
        : ''
    }
  </li>`;
}

export interface SettingsViewState {
  settings: Settings;
  suggestions: PlaceSuggestion[];
  searchNote: string;
  searchQuery: string;
}

export function renderSettingsSheet(view: SettingsViewState): string {
  const { settings, suggestions, searchNote, searchQuery } = view;
  const t = settings.ride.thresholds;

  const suggestionList = suggestions
    .map(
      (s) =>
        `<li><button type="button" data-suggestion='${esc(
          JSON.stringify(s),
        )}'>${esc(s.label)}</button></li>`,
    )
    .join('');

  return `<div class="sheet-grab" aria-hidden="true"></div>
  <div class="sheet-head">
    <h2>Configurações</h2>
    <button type="button" class="icon-btn" data-action="close-settings" title="Fechar">
      <span class="sr-only">Fechar</span><span class="icon">${uiIcon('close')}</span>
    </button>
  </div>
  <div class="sheet-body">
    <fieldset>
      <legend>Saídas</legend>
      ${settings.ride.schedules.map(scheduleBlock).join('')}
    </fieldset>

    <fieldset>
      <legend>Chuva</legend>
      ${numberField('rainProbOkPct', 'Probabilidade máxima tranquila', t.rainProbOkPct, {
        max: 100,
        unit: '%',
        hint: 'acima disso vira fronteira',
      })}
      ${numberField('rainProbBadPct', 'Probabilidade que manda pro buteco', t.rainProbBadPct, {
        max: 100,
        unit: '%',
      })}
      ${numberField('precipOkMm', 'Chuva somada tranquila', t.precipOkMm, {
        max: 100,
        step: 0.1,
        unit: 'mm',
      })}
      ${numberField('precipBadMm', 'Chuva somada que manda pro buteco', t.precipBadMm, {
        max: 200,
        step: 0.1,
        unit: 'mm',
      })}
    </fieldset>

    <fieldset>
      <legend>Vento e temperatura</legend>
      ${numberField('gustOkKmh', 'Rajada tranquila até', t.gustOkKmh, { max: 200, unit: 'km/h' })}
      ${numberField('gustBadKmh', 'Rajada que manda pro buteco', t.gustBadKmh, {
        max: 300,
        unit: 'km/h',
      })}
      ${numberField('feelsMinC', 'Sensação mínima', t.feelsMinC, {
        min: -40,
        max: 40,
        unit: '°C',
      })}
      ${numberField('feelsMaxC', 'Sensação máxima', t.feelsMaxC, {
        min: -20,
        max: 60,
        unit: '°C',
      })}
      ${numberField('feelsToleranceC', 'Tolerância fora da faixa', t.feelsToleranceC, {
        max: 15,
        unit: '°C',
        hint: 'até aqui é "na coragem"',
      })}
    </fieldset>

    <fieldset>
      <legend>Luz e pista</legend>
      <label class="field">
        <span>Checar se já clareou<small>compara a saída com o nascer do sol</small></span>
        <input type="checkbox" data-th-bool="checkDaylight" ${
          t.checkDaylight ? 'checked' : ''
        } />
      </label>
      ${numberField('darkBorderlineMinutes', 'Escuro tolerável', t.darkBorderlineMinutes, {
        max: 180,
        unit: 'min',
      })}
      ${numberField('wetRoadLookbackHours', 'Olhar chuva das últimas', t.wetRoadLookbackHours, {
        max: 24,
        unit: 'h',
      })}
      ${numberField('wetRoadWarnMm', 'Pista molhada a partir de', t.wetRoadWarnMm, {
        max: 100,
        step: 0.1,
        unit: 'mm',
      })}
      ${numberField('wetRoadBadMm', 'Pista encharcada a partir de', t.wetRoadBadMm, {
        max: 200,
        step: 0.1,
        unit: 'mm',
      })}
    </fieldset>

    <fieldset>
      <legend>Locais</legend>
      <ul class="place-list">
        ${settings.places
          .map((p) =>
            placeRow(p, p.id === settings.activePlaceId, settings.places.length > 1),
          )
          .join('')}
      </ul>
      <label class="field" style="display:block">
        <span>Adicionar local</span>
        <input
          type="search"
          id="place-search"
          placeholder="Buscar cidade…"
          value="${esc(searchQuery)}"
          autocomplete="off"
        />
      </label>
      <ul class="suggestions">${suggestionList}</ul>
      ${searchNote ? `<p class="search-note">${esc(searchNote)}</p>` : ''}
    </fieldset>
  </div>

  <div class="sheet-foot">
    <button type="button" class="btn" data-action="reset-defaults">Restaurar padrões</button>
    <button type="button" class="btn primary" data-action="close-settings">Pronto</button>
  </div>`;
}
