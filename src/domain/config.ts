/** Configurações da decisão do pedal. Tudo ajustável na tela de ajustes. */

export interface RideSchedule {
  id: string;
  /** "Manhã", "Fim de tarde" */
  label: string;
  startHour: number;
  startMinute: number;
  durationHours: number;
  /** 0 = domingo … 6 = sábado */
  weekdays: number[];
  enabled: boolean;
}

export interface Thresholds {
  /** probabilidade máxima de chuva na janela */
  rainProbOkPct: number;
  rainProbBadPct: number;
  /** precipitação somada na janela */
  precipOkMm: number;
  precipBadMm: number;
  /** rajada máxima na janela */
  gustOkKmh: number;
  gustBadKmh: number;
  /** faixa confortável de sensação térmica */
  feelsMinC: number;
  feelsMaxC: number;
  /** quantos °C fora da faixa ainda contam como fronteira */
  feelsToleranceC: number;
  /** checar se já clareou na hora da saída */
  checkDaylight: boolean;
  /** até quantos minutos antes do nascer do sol conta como fronteira */
  darkBorderlineMinutes: number;
  /** janela de chuva anterior usada para "pista molhada" */
  wetRoadLookbackHours: number;
  wetRoadWarnMm: number;
  wetRoadBadMm: number;
}

export interface RideConfig {
  schedules: RideSchedule[];
  thresholds: Thresholds;
}

export const DEFAULT_SCHEDULES: RideSchedule[] = [
  {
    id: 'manha',
    label: 'Manhã',
    startHour: 6,
    startMinute: 0,
    durationHours: 2,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    enabled: true,
  },
  {
    id: 'tarde',
    label: 'Fim de tarde',
    startHour: 17,
    startMinute: 0,
    durationHours: 2,
    weekdays: [1, 2, 3, 4, 5],
    enabled: true,
  },
];

export const DEFAULT_THRESHOLDS: Thresholds = {
  rainProbOkPct: 30,
  rainProbBadPct: 50,
  precipOkMm: 0.5,
  precipBadMm: 2,
  gustOkKmh: 35,
  gustBadKmh: 45,
  feelsMinC: 10,
  feelsMaxC: 32,
  feelsToleranceC: 3,
  checkDaylight: true,
  darkBorderlineMinutes: 30,
  wetRoadLookbackHours: 6,
  wetRoadWarnMm: 0.5,
  wetRoadBadMm: 4,
};

export const DEFAULT_RIDE_CONFIG: RideConfig = {
  schedules: DEFAULT_SCHEDULES,
  thresholds: DEFAULT_THRESHOLDS,
};
