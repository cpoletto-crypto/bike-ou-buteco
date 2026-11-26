import type { IconKey } from '../domain/wmo';
import type { Grade } from '../domain/verdict';

const S = (body: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const SUN = '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>';
const CLOUD = '<path d="M7 18.5h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1A3.75 3.75 0 0 0 7 18.5Z"/>';
const SUN_SMALL = '<circle cx="8.5" cy="7.5" r="3"/><path d="M8.5 1.8v1.6M2.8 7.5H4.4M12.6 7.5h1.6M4.5 3.5l1.1 1.1M11.4 3.5l-1.1 1.1"/>';

const WEATHER: Record<IconKey, string> = {
  sol: S(SUN),
  'sol-nuvem': S(`${SUN_SMALL}<path d="M9 19h8a3.2 3.2 0 0 0 .2-6.4A5 5 0 0 0 8 11.6 3.7 3.7 0 0 0 9 19Z"/>`),
  nuvem: S(CLOUD),
  nublado: S(`<path d="M5.5 15.5h9a3.2 3.2 0 0 0 .2-6.4A5 5 0 0 0 5.4 8.2 3.7 3.7 0 0 0 5.5 15.5Z"/><path d="M9 19h9.2a3 3 0 0 0 .4-6"/>`),
  nevoeiro: S(
    '<path d="M7 13.5h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1A3.75 3.75 0 0 0 7 13.5Z"/><path d="M4.5 17h7M14 17h5.5M7 20.5h10"/>',
  ),
  garoa: S(`<path d="M7 14.5h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1A3.75 3.75 0 0 0 7 14.5Z"/><path d="M9 18v1.5M13 17.8v2M17 18v1.5"/>`),
  chuva: S(`<path d="M7 14.5h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1A3.75 3.75 0 0 0 7 14.5Z"/><path d="M8.5 17.5 7.5 21M13 17.5 12 21M17.5 17.5 16.5 21"/>`),
  'chuva-forte': S(`<path d="M7 13.5h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1A3.75 3.75 0 0 0 7 13.5Z"/><path d="M7.5 16 6 21.5M12 16l-1.5 5.5M16.5 16 15 21.5M19.5 16.5 18.6 20"/>`),
  pancada: S(`${SUN_SMALL}<path d="M9 16h8a3.2 3.2 0 0 0 .2-6.4A5 5 0 0 0 8 8.6 3.7 3.7 0 0 0 9 16Z"/><path d="M11 18.5 10 21.5M15 18.5 14 21.5"/>`),
  neve: S(`<path d="M7 14.5h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1A3.75 3.75 0 0 0 7 14.5Z"/><path d="M9 18.5h.01M13 20h.01M17 18.5h.01M11 21h.01M15 17.5h.01"/>`),
  trovoada: S(`<path d="M7 13h10a3.5 3.5 0 0 0 .3-7 5.5 5.5 0 0 0-10.5-1A3.75 3.75 0 0 0 7 13Z"/><path d="m13 15.5-3.5 4h3l-1 4 4.5-5h-3l1.5-3Z"/>`),
};

export function weatherIcon(icon: IconKey): string {
  return WEATHER[icon];
}

/** Ícone do veredito: bicicleta, bicicleta com ressalva, copo. */
const GRADE: Record<Grade, string> = {
  ok: S('<circle cx="5.5" cy="17" r="3.2"/><circle cx="18.5" cy="17" r="3.2"/><path d="M8.5 17h7l-4-8.5h-2"/><path d="m15.5 17-3-8.5 2.5-2.2h2.2"/><path d="M8 8.8h4"/>'),
  borderline: S('<circle cx="5.5" cy="17" r="3.2"/><circle cx="18.5" cy="17" r="3.2"/><path d="M8.5 17h7l-4-8.5h-2"/><path d="m15.5 17-3-8.5 2.5-2.2h2.2"/><path d="M8 8.8h4"/><path d="M12 2.2v3M12 6.9h.01"/>'),
  bad: S('<path d="M7 4.5h8.5l-.9 15a1.6 1.6 0 0 1-1.6 1.5H9.5a1.6 1.6 0 0 1-1.6-1.5L7 4.5Z"/><path d="M7.3 9.5h7.9"/><path d="M15.4 7.5h2.3a1.8 1.8 0 0 1 1.8 1.8v3.4a1.8 1.8 0 0 1-1.8 1.8h-2.6"/>'),
  unknown: S('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.9.7c0 1.7-2.5 2-2.5 3.5"/><path d="M12 17h.01"/>'),
};

export function gradeIcon(grade: Grade): string {
  return GRADE[grade];
}

export const UI_ICONS: Record<string, string> = {
  refresh: S('<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.5 3.5v4h-4"/>'),
  gear: S('<circle cx="12" cy="12" r="3"/><path d="M19.3 14.2a7.6 7.6 0 0 0 0-4.4l2-1.4-2-3.4-2.3.9a7.7 7.7 0 0 0-3.8-2.2L12.6 1h-3.9l-.6 2.7a7.7 7.7 0 0 0-3.8 2.2l-2.3-.9-2 3.4 2 1.4a7.6 7.6 0 0 0 0 4.4l-2 1.4 2 3.4 2.3-.9a7.7 7.7 0 0 0 3.8 2.2l.6 2.7h3.9l.6-2.7a7.7 7.7 0 0 0 3.8-2.2l2.3.9 2-3.4-2-1.4Z"/>'),
  close: S('<path d="M6 6l12 12M18 6 6 18"/>'),
  trash: S('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l.8 13h9.4l.8-13"/>'),
  up: S('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down: S('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  offline: S('<path d="M12 20h.01"/><path d="M3 5l18 14"/><path d="M5 12.5a9 9 0 0 1 4-2.3M15.5 10.8a9 9 0 0 1 3.5 1.7"/><path d="M8.5 16a5 5 0 0 1 2.3-1.1"/>'),
};

export function uiIcon(name: string): string {
  return UI_ICONS[name] ?? '';
}

/** Marca do app: roda de bicicleta + copo, legível pequeno. */
export const BRAND_MARK = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
  <circle cx="8.6" cy="15" r="5.2" stroke="currentColor" stroke-width="1.7"/>
  <circle cx="8.6" cy="15" r="1.1" fill="currentColor"/>
  <path d="M8.6 15 11.4 9.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M15.4 4.6h5.2l-.6 8.4a1.3 1.3 0 0 1-1.3 1.2h-1.4a1.3 1.3 0 0 1-1.3-1.2l-.6-8.4Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M15.6 7.6h4.8" stroke="currentColor" stroke-width="1.3"/>
</svg>`;
