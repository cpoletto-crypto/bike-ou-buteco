import { describe, expect, it } from 'vitest';
import { localIsoToEpoch } from '../src/api/forecast';
import { DEFAULT_SCHEDULES } from '../src/domain/config';
import { nextRides, rideRangeLabel } from '../src/domain/rides';
import { OFFSET } from './fixtures';

// 2026-11-26 é uma quinta-feira
const at = (iso: string) => localIsoToEpoch(iso, OFFSET);

describe('nextRides', () => {
  it('lista as próximas saídas com rótulo em linguagem natural', () => {
    const rides = nextRides(at('2026-11-26T05:00'), DEFAULT_SCHEDULES, OFFSET, 5);
    expect(rides.map((r) => r.label)).toEqual([
      'Hoje 6h',
      'Hoje 17h',
      'Amanhã 6h',
      'Amanhã 17h',
      'Sáb 6h',
    ]);
  });

  it('mantém a saída que já começou mas ainda não acabou', () => {
    const rides = nextRides(at('2026-11-26T06:30'), DEFAULT_SCHEDULES, OFFSET, 2);
    expect(rides[0]?.label).toBe('Hoje 6h');
    expect(rides[1]?.label).toBe('Hoje 17h');
  });

  it('descarta a saída depois que a janela fecha', () => {
    const rides = nextRides(at('2026-11-26T08:00'), DEFAULT_SCHEDULES, OFFSET, 1);
    expect(rides[0]?.label).toBe('Hoje 17h');
  });

  it('no fim de semana só tem a saída da manhã', () => {
    // sábado, depois da janela da manhã: não há saída de fim de tarde
    const rides = nextRides(at('2026-11-28T08:00'), DEFAULT_SCHEDULES, OFFSET, 3);
    expect(rides.map((r) => r.label)).toEqual(['Amanhã 6h', 'Seg 6h', 'Seg 17h']);
  });

  it('respeita a duração configurada na janela', () => {
    const rides = nextRides(
      at('2026-11-26T05:00'),
      [{ ...DEFAULT_SCHEDULES[0]!, startHour: 6, startMinute: 30, durationHours: 3 }],
      OFFSET,
      1,
    );
    expect(rides[0]?.label).toBe('Hoje 6h30');
    expect(rideRangeLabel(rides[0]!, OFFSET)).toBe('6h30–9h30');
  });

  it('sem programação ativa não há saídas', () => {
    const rides = nextRides(
      at('2026-11-26T05:00'),
      DEFAULT_SCHEDULES.map((s) => ({ ...s, enabled: false })),
      OFFSET,
      5,
    );
    expect(rides).toEqual([]);
  });
});
