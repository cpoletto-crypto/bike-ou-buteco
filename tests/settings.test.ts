import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS } from '../src/domain/config';
import { POMERODE, defaultSettings, migrateSettings } from '../src/state/settings';
import { describeWeather } from '../src/domain/wmo';

describe('migrateSettings', () => {
  it('lixo total cai no padrão', () => {
    expect(migrateSettings(null)).toEqual(defaultSettings());
    expect(migrateSettings('nada disso')).toEqual(defaultSettings());
    expect(migrateSettings({ places: 'errado' }).places[0]).toEqual(POMERODE);
  });

  it('aproveita o que dá e completa o resto', () => {
    const s = migrateSettings({
      version: 0,
      places: [{ id: 'joinville', name: 'Joinville', latitude: -26.3, longitude: -48.84 }],
      activePlaceId: 'joinville',
      ride: { thresholds: { gustOkKmh: 28 } },
    });
    expect(s.places).toHaveLength(1);
    expect(s.places[0]?.label).toBe('Joinville');
    expect(s.places[0]?.timezone).toBe('America/Sao_Paulo');
    expect(s.activePlaceId).toBe('joinville');
    expect(s.ride.thresholds.gustOkKmh).toBe(28);
    expect(s.ride.thresholds.feelsMaxC).toBe(DEFAULT_THRESHOLDS.feelsMaxC);
    expect(s.ride.schedules).toHaveLength(2);
  });

  it('descarta local sem coordenada válida', () => {
    const s = migrateSettings({ places: [{ name: 'Sem lat/lon' }] });
    expect(s.places).toEqual(defaultSettings().places);
  });

  it('local ativo inexistente volta para o primeiro', () => {
    const s = migrateSettings({ activePlaceId: 'sumiu' });
    expect(s.activePlaceId).toBe(POMERODE.id);
  });

  it('mantém limites coerentes mesmo se vierem invertidos', () => {
    const s = migrateSettings({
      ride: { thresholds: { rainProbOkPct: 80, rainProbBadPct: 20, feelsMinC: 30, feelsMaxC: 5 } },
    });
    expect(s.ride.thresholds.rainProbBadPct).toBe(80);
    expect(s.ride.thresholds.feelsMinC).toBe(5);
    expect(s.ride.thresholds.feelsMaxC).toBe(30);
  });

  it('aceita número vindo como texto com vírgula', () => {
    const s = migrateSettings({ ride: { thresholds: { precipOkMm: '0,8' } } });
    expect(s.ride.thresholds.precipOkMm).toBeCloseTo(0.8);
  });

  it('dia da semana fora de 0–6 é ignorado', () => {
    const s = migrateSettings({
      ride: { schedules: [{ id: 'm', weekdays: [1, 2, 9, -3, 2] }] },
    });
    expect(s.ride.schedules[0]?.weekdays).toEqual([1, 2]);
  });
});

describe('describeWeather', () => {
  it('cobre todos os códigos documentados da WMO', () => {
    const codes = [
      0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82,
      85, 86, 95, 96, 99,
    ];
    for (const code of codes) {
      const d = describeWeather(code);
      expect(d.text).not.toMatch(/desconhec/i);
      expect(d.text.length).toBeGreaterThan(3);
      expect(d.icon).toBeTruthy();
    }
  });

  it('código fora da tabela cai no grupo da dezena, sem "desconhecido"', () => {
    expect(describeWeather(68).text).toBe('Chuva');
    expect(describeWeather(97).text).toBe('Trovoada');
    expect(describeWeather(null).text).toBe('Sem dados');
  });
});
