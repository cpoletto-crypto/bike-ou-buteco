/**
 * Códigos de tempo da WMO usados pelo Open-Meteo → texto em pt-BR e
 * chave de ícone. Cobre todos os códigos documentados; nada de "desconhecido"
 * na tela: código fora da tabela cai no grupo mais próximo pela dezena.
 */

export type IconKey =
  | 'sol'
  | 'sol-nuvem'
  | 'nuvem'
  | 'nublado'
  | 'nevoeiro'
  | 'garoa'
  | 'chuva'
  | 'chuva-forte'
  | 'pancada'
  | 'neve'
  | 'trovoada';

export interface WeatherDescription {
  code: number;
  text: string;
  icon: IconKey;
}

const TABLE: Record<number, { text: string; icon: IconKey }> = {
  0: { text: 'Céu limpo', icon: 'sol' },
  1: { text: 'Predominantemente limpo', icon: 'sol' },
  2: { text: 'Parcialmente nublado', icon: 'sol-nuvem' },
  3: { text: 'Nublado', icon: 'nublado' },

  45: { text: 'Nevoeiro', icon: 'nevoeiro' },
  48: { text: 'Nevoeiro com geada', icon: 'nevoeiro' },

  51: { text: 'Garoa fraca', icon: 'garoa' },
  53: { text: 'Garoa moderada', icon: 'garoa' },
  55: { text: 'Garoa forte', icon: 'garoa' },
  56: { text: 'Garoa congelante fraca', icon: 'garoa' },
  57: { text: 'Garoa congelante forte', icon: 'garoa' },

  61: { text: 'Chuva fraca', icon: 'chuva' },
  63: { text: 'Chuva moderada', icon: 'chuva' },
  65: { text: 'Chuva forte', icon: 'chuva-forte' },
  66: { text: 'Chuva congelante fraca', icon: 'chuva' },
  67: { text: 'Chuva congelante forte', icon: 'chuva-forte' },

  71: { text: 'Neve fraca', icon: 'neve' },
  73: { text: 'Neve moderada', icon: 'neve' },
  75: { text: 'Neve forte', icon: 'neve' },
  77: { text: 'Grãos de neve', icon: 'neve' },

  80: { text: 'Pancadas de chuva fracas', icon: 'pancada' },
  81: { text: 'Pancadas de chuva moderadas', icon: 'pancada' },
  82: { text: 'Pancadas de chuva violentas', icon: 'chuva-forte' },

  85: { text: 'Pancadas de neve fracas', icon: 'neve' },
  86: { text: 'Pancadas de neve fortes', icon: 'neve' },

  95: { text: 'Trovoada', icon: 'trovoada' },
  96: { text: 'Trovoada com granizo', icon: 'trovoada' },
  99: { text: 'Trovoada com granizo forte', icon: 'trovoada' },
};

/** Fallback por dezena, para nunca mostrar "desconhecido". */
const BY_DECADE: Array<[number, { text: string; icon: IconKey }]> = [
  [0, { text: 'Céu limpo', icon: 'sol' }],
  [40, { text: 'Nevoeiro', icon: 'nevoeiro' }],
  [50, { text: 'Garoa', icon: 'garoa' }],
  [60, { text: 'Chuva', icon: 'chuva' }],
  [70, { text: 'Neve', icon: 'neve' }],
  [80, { text: 'Pancadas de chuva', icon: 'pancada' }],
  [90, { text: 'Trovoada', icon: 'trovoada' }],
];

export function describeWeather(code: number | null | undefined): WeatherDescription {
  if (code === null || code === undefined || !Number.isFinite(code)) {
    return { code: -1, text: 'Sem dados', icon: 'nuvem' };
  }
  const exact = TABLE[code];
  if (exact) return { code, text: exact.text, icon: exact.icon };

  let chosen = BY_DECADE[0]![1];
  for (const [floor, entry] of BY_DECADE) {
    if (code >= floor) chosen = entry;
  }
  return { code, text: chosen.text, icon: chosen.icon };
}

/** Códigos que indicam precipitação de qualquer tipo. */
export function isWetCode(code: number | null): boolean {
  if (code === null) return false;
  return code >= 51;
}
