import './styles/app.css';

import { fetchForecast } from './api/forecast';
import { debounce, searchPlaces } from './api/geocoding';
import type { Forecast, PlaceSuggestion } from './api/types';
import { DEFAULT_RIDE_CONFIG } from './domain/config';
import { nextRides } from './domain/rides';
import { evaluateRides } from './domain/verdict';
import { isStale, readCache, writeCache } from './state/cache';
import { addPlace, movePlace, placeFromSuggestion, removePlace } from './state/locations';
import {
  activePlace,
  loadSettings,
  saveSettings,
  type Settings,
} from './state/settings';
import {
  renderApp,
  renderPlaceSelect,
  renderShellIcons,
  renderStatus,
  type ViewModel,
} from './ui/render';
import { renderSettingsSheet } from './ui/sections/settings';
import type { HourlyRange } from './ui/sections/hourly';

const RIDE_CARDS = 5;

/** No celular o padrão é 24h: cabe mais perto da tela e é o que importa hoje. */
const defaultRange = (): HourlyRange =>
  window.matchMedia('(max-width: 32rem)').matches ? 24 : 48;

const appEl = document.getElementById('app') as HTMLElement;
const statusEl = document.getElementById('status') as HTMLElement;
const placeSelect = document.getElementById('place-select') as HTMLSelectElement;
const dialog = document.getElementById('settings-dialog') as HTMLDialogElement;
const refreshBtn = document.querySelector<HTMLButtonElement>('[data-action="refresh"]')!;

interface AppState {
  settings: Settings;
  forecast: Forecast | null;
  hourlyRange: HourlyRange;
  loading: boolean;
  networkFailed: boolean;
  errorMessage: string | null;
  suggestions: PlaceSuggestion[];
  searchNote: string;
  searchQuery: string;
}

const state: AppState = {
  settings: loadSettings(),
  forecast: null,
  hourlyRange: defaultRange(),
  loading: false,
  networkFailed: false,
  errorMessage: null,
  suggestions: [],
  searchNote: '',
  searchQuery: '',
};

let inFlight: AbortController | null = null;

// -------------------------------------------------------------------- view

function viewModel(): ViewModel {
  const nowEpoch = Date.now();
  const f = state.forecast;
  const offset = f?.utcOffsetSeconds ?? 0;
  const rides = f
    ? nextRides(nowEpoch, state.settings.ride.schedules, offset, RIDE_CARDS)
    : [];
  const verdicts = f ? evaluateRides(rides, f, state.settings.ride.thresholds) : [];

  return {
    settings: state.settings,
    forecast: f,
    rides,
    verdicts,
    nowEpoch,
    hourlyRange: state.hourlyRange,
    loading: state.loading,
    networkFailed: state.networkFailed,
    errorMessage: state.errorMessage,
  };
}

function paint(): void {
  const vm = viewModel();
  renderApp(appEl, vm);
  renderStatus(statusEl, vm);
  renderPlaceSelect(placeSelect, state.settings);
  refreshBtn.dataset['busy'] = String(state.loading);
  if (dialog.open) paintSettings();
}

function paintSettings(): void {
  const focusedSearch = document.activeElement?.id === 'place-search';
  dialog.innerHTML = renderSettingsSheet({
    settings: state.settings,
    suggestions: state.suggestions,
    searchNote: state.searchNote,
    searchQuery: state.searchQuery,
  });
  if (focusedSearch) {
    const input = dialog.querySelector<HTMLInputElement>('#place-search');
    input?.focus();
    const end = input?.value.length ?? 0;
    input?.setSelectionRange(end, end);
  }
}

function persist(): void {
  saveSettings(state.settings);
}

// ------------------------------------------------------------------- dados

/** stale-while-revalidate: pinta o cache e só então vai à rede. */
async function load({ force = false }: { force?: boolean } = {}): Promise<void> {
  const place = activePlace(state.settings);

  const cached = readCache(place.id);
  if (cached) {
    state.forecast = cached;
    state.errorMessage = null;
    paint();
    if (!force && !isStale(cached)) return;
  } else {
    state.forecast = null;
  }

  inFlight?.abort();
  const controller = new AbortController();
  inFlight = controller;

  state.loading = true;
  paint();

  try {
    const forecast = await fetchForecast(
      {
        latitude: place.latitude,
        longitude: place.longitude,
        timezone: place.timezone,
      },
      { signal: controller.signal },
    );
    if (controller.signal.aborted) return;
    state.forecast = forecast;
    state.networkFailed = false;
    state.errorMessage = null;
    writeCache(place.id, forecast);
  } catch (err) {
    if (controller.signal.aborted) return;
    state.networkFailed = true;
    state.errorMessage =
      err instanceof Error && err.message
        ? `Sem conexão com o Open-Meteo (${err.message}).`
        : 'Sem conexão com o Open-Meteo.';
  } finally {
    if (!controller.signal.aborted) {
      state.loading = false;
      inFlight = null;
      paint();
    }
  }
}

// ------------------------------------------------------------------ eventos

refreshBtn.addEventListener('click', () => void load({ force: true }));

// alternância 24h / 48h do gráfico de chuva
appEl.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const btn = target.closest<HTMLButtonElement>('[data-range]');
  if (!btn) return;
  const range = Number(btn.dataset['range']);
  if (range !== 24 && range !== 48) return;
  state.hourlyRange = range;
  paint();
});

document
  .querySelector<HTMLButtonElement>('[data-action="open-settings"]')!
  .addEventListener('click', () => {
    state.suggestions = [];
    state.searchNote = '';
    state.searchQuery = '';
    paintSettings();
    dialog.showModal();
  });

placeSelect.addEventListener('change', () => {
  state.settings = { ...state.settings, activePlaceId: placeSelect.value };
  persist();
  void load();
});

// revalida ao voltar o foco da aba, se o cache passou de 15 min
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (!state.forecast || isStale(state.forecast)) void load();
  else paint(); // os rótulos "Hoje/Amanhã" e a próxima saída envelhecem
});

const runSearch = debounce((query: string) => {
  state.searchQuery = query;
  if (query.trim().length < 2) {
    state.suggestions = [];
    state.searchNote = '';
    paintSettings();
    return;
  }
  searchPlaces(query)
    .then((results) => {
      state.suggestions = results;
      state.searchNote = results.length === 0 ? 'Nenhum local encontrado.' : '';
      paintSettings();
    })
    .catch(() => {
      state.suggestions = [];
      state.searchNote = 'Não foi possível buscar agora.';
      paintSettings();
    });
}, 350);

dialog.addEventListener('input', (event) => {
  const el = event.target;
  if (!(el instanceof HTMLInputElement)) return;

  if (el.id === 'place-search') {
    state.searchQuery = el.value;
    runSearch(el.value);
    return;
  }

  const thresholds = { ...state.settings.ride.thresholds };
  const schedules = state.settings.ride.schedules.map((s) => ({ ...s }));
  let changed = false;

  const thKey = el.dataset['th'];
  if (thKey && thKey in thresholds) {
    const value = Number(el.value.replace(',', '.'));
    if (Number.isFinite(value)) {
      (thresholds as unknown as Record<string, number>)[thKey] = value;
      changed = true;
    }
  }

  const boolKey = el.dataset['thBool'];
  if (boolKey && boolKey in thresholds) {
    (thresholds as unknown as Record<string, boolean>)[boolKey] = el.checked;
    changed = true;
  }

  const schedId = el.dataset['sched'];
  if (schedId) {
    const s = schedules.find((x) => x.id === schedId);
    if (s) {
      const weekday = el.dataset['weekday'];
      if (weekday !== undefined) {
        const day = Number(weekday);
        s.weekdays = el.checked
          ? [...new Set([...s.weekdays, day])].sort((a, b) => a - b)
          : s.weekdays.filter((d) => d !== day);
        changed = true;
      } else if (el.dataset['field'] === 'enabled') {
        s.enabled = el.checked;
        changed = true;
      } else if (el.dataset['field'] === 'start' && /^\d{1,2}:\d{2}$/.test(el.value)) {
        const [h, m] = el.value.split(':');
        s.startHour = Number(h);
        s.startMinute = Number(m);
        changed = true;
      } else if (el.dataset['field'] === 'durationHours') {
        const v = Number(el.value);
        if (Number.isFinite(v) && v >= 1) {
          s.durationHours = v;
          changed = true;
        }
      }
    }
  }

  if (!changed) return;
  state.settings = { ...state.settings, ride: { schedules, thresholds } };
  persist();
  // repinta só o app; o formulário fica como está para não perder o foco
  const vm = viewModel();
  renderApp(appEl, vm);
  renderStatus(statusEl, vm);
});

dialog.addEventListener('click', (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const btn = target.closest('button');
  if (!btn) return;

  const action = btn.dataset['action'];
  if (action === 'close-settings') {
    dialog.close();
    return;
  }
  if (action === 'reset-defaults') {
    state.settings = {
      ...state.settings,
      ride: JSON.parse(JSON.stringify(DEFAULT_RIDE_CONFIG)),
    };
    persist();
    paint();
    return;
  }

  const suggestionJson = btn.dataset['suggestion'];
  if (suggestionJson) {
    const suggestion = JSON.parse(suggestionJson) as PlaceSuggestion;
    const place = placeFromSuggestion(suggestion, state.settings.places);
    state.settings = addPlace(state.settings, place);
    state.suggestions = [];
    state.searchQuery = '';
    state.searchNote = '';
    persist();
    paint();
    void load();
    return;
  }

  const removeId = btn.dataset['placeRemove'];
  if (removeId) {
    const wasActive = state.settings.activePlaceId === removeId;
    state.settings = removePlace(state.settings, removeId);
    persist();
    paint();
    if (wasActive) void load();
    return;
  }

  const moveDir = btn.dataset['placeMove'];
  const moveId = btn.dataset['place'];
  if (moveDir && moveId) {
    state.settings = movePlace(state.settings, moveId, moveDir === 'up' ? -1 : 1);
    persist();
    paint();
  }
});

dialog.addEventListener('close', () => {
  state.suggestions = [];
  paint();
});

// relógio: mantém "Hoje/Amanhã" e a próxima saída coerentes
setInterval(() => {
  if (document.visibilityState === 'visible' && !state.loading) paint();
}, 60_000);

// ------------------------------------------------------------------ arranque

renderShellIcons(document);
renderPlaceSelect(placeSelect, state.settings);
void load();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch(() => {
        // sem service worker o app continua funcionando online
      });
  });
}
