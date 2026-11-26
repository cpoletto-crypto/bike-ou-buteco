import { describe, expect, it } from 'vitest';
import { DEFAULT_THRESHOLDS } from '../src/domain/config';
import { evaluateRide } from '../src/domain/verdict';
import { makeData, makeRide } from './fixtures';

const T = DEFAULT_THRESHOLDS;
const DAYS = ['2026-11-25', '2026-11-26', '2026-11-27'];

/** Dia liso: sem chuva, vento fraco, 21 °C, sol nasce 5h15. */
const bomDia = () => makeData(DAYS);

describe('evaluateRide', () => {
  it('dia claramente bom → Bike!', () => {
    const v = evaluateRide(makeRide('2026-11-26', 6), bomDia(), T);
    expect(v.grade).toBe('ok');
    expect(v.label).toBe('Bike!');
    expect(v.short).toBe('Bike');
    expect(v.reason).toBe('sensação 21 °C, chuva 5%, rajadas de 18 km/h');
  });

  it('chuva dentro da janela → Buteco!, com hora e volume', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour >= 18
        ? { prob: 60, precip: 1.2 }
        : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 17, 2, 'Fim de tarde'), data, T);
    expect(v.label).toBe('Buteco!');
    expect(v.reason).toBe('chuva de 60% a partir das 18h (1,2 mm)');
  });

  it('rajada alta → Buteco!, com a hora da rajada', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour === 18 ? { gust: 52 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 17, 2, 'Fim de tarde'), data, T);
    expect(v.label).toBe('Buteco!');
    expect(v.reason).toBe('rajadas de 52 km/h às 18h');
  });

  it('frio demais → Buteco!', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour === 6 ? { feels: 4, temp: 6 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 6), data, T);
    expect(v.label).toBe('Buteco!');
    expect(v.reason).toBe('frio: sensação de 4 °C às 6h');
  });

  it('calor demais → Buteco!', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour >= 17 ? { feels: 38, temp: 36 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 17, 2, 'Fim de tarde'), data, T);
    expect(v.label).toBe('Buteco!');
    expect(v.reason).toBe('calor: sensação de 38 °C às 17h');
  });

  it('chuva na faixa de fronteira → Bike, na coragem', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour === 18 ? { prob: 40 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 17, 2, 'Fim de tarde'), data, T);
    expect(v.grade).toBe('borderline');
    expect(v.label).toBe('Bike, na coragem');
    expect(v.short).toBe('Na coragem');
    expect(v.reason).toBe('chuva de 40% a partir das 18h');
  });

  it('sensação 2 °C fora da faixa → fronteira, não buteco', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour === 6 ? { feels: 8 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 6), data, T);
    expect(v.grade).toBe('borderline');
    expect(v.reason).toBe('frio: sensação de 8 °C às 6h');
  });

  it('ainda escuro às 6h → fronteira, citando o nascer do sol', () => {
    const data = makeData(DAYS, () => ({}), () => ({ sunrise: '06:12' }));
    const v = evaluateRide(makeRide('2026-11-26', 6), data, T);
    expect(v.grade).toBe('borderline');
    expect(v.reason).toBe('ainda escuro às 6h (sol nasce 6h12)');
  });

  it('muito escuro às 6h (sol só às 7h) → Buteco!', () => {
    const data = makeData(DAYS, () => ({}), () => ({ sunrise: '07:00' }));
    const v = evaluateRide(makeRide('2026-11-26', 6), data, T);
    expect(v.label).toBe('Buteco!');
    expect(v.reason).toBe('ainda escuro às 6h (sol nasce 7h)');
  });

  it('escurece antes do fim da janela das 17h', () => {
    const data = makeData(DAYS, () => ({}), () => ({ sunset: '18:10' }));
    const v = evaluateRide(makeRide('2026-11-26', 17, 2, 'Fim de tarde'), data, T);
    expect(v.label).toBe('Buteco!');
    expect(v.reason).toBe('escurece antes do fim da janela (sol se põe 18h10)');
  });

  it('pista molhada pela chuva da madrugada', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour >= 1 && hour <= 4 ? { precip: 1, prob: 80 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 6), data, T);
    expect(v.label).toBe('Buteco!');
    expect(v.reason).toBe('pista provavelmente molhada: 4 mm de chuva na madrugada');
  });

  it('chuvisco na madrugada só dá fronteira', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour === 3 ? { precip: 1.4, prob: 70 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 6), data, T);
    expect(v.grade).toBe('borderline');
    expect(v.reason).toBe('pista provavelmente molhada: 1,4 mm de chuva na madrugada');
  });

  it('janela além do horizonte da previsão → sem veredito', () => {
    const v = evaluateRide(makeRide('2026-12-20', 6), bomDia(), T);
    expect(v.grade).toBe('unknown');
    expect(v.label).toBe('Sem dados');
    expect(v.short).toBe('—');
    expect(v.reason).toBe('janela além do horizonte da previsão');
    expect(v.checks).toEqual([]);
  });

  it('janela só parcialmente coberta → sem veredito', () => {
    const data = makeData(DAYS);
    // janela de 3h começando na última hora disponível
    const v = evaluateRide(makeRide('2026-11-27', 22, 3), data, T);
    expect(v.grade).toBe('unknown');
    expect(v.reason).toBe('sem dados horários completos para essa janela');
  });

  it('o pior critério manda: chuva de fronteira perde para rajada estourada', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour === 18 ? { prob: 40, gust: 60 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 17, 2, 'Fim de tarde'), data, T);
    expect(v.label).toBe('Buteco!');
    expect(v.reason).toBe('rajadas de 60 km/h às 18h');
  });

  it('empate de nota: a chuva tem prioridade no motivo', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour === 18 ? { prob: 40, gust: 40 } : {},
    );
    const v = evaluateRide(makeRide('2026-11-26', 17, 2, 'Fim de tarde'), data, T);
    expect(v.grade).toBe('borderline');
    expect(v.checks.find((c) => c.id === 'gust')?.grade).toBe('borderline');
    expect(v.reason).toBe('chuva de 40% a partir das 18h');
  });

  it('limites ajustados mudam o veredito', () => {
    const data = makeData(DAYS, (date, hour) =>
      date === '2026-11-26' && hour === 18 ? { gust: 40 } : {},
    );
    const ride = makeRide('2026-11-26', 17, 2, 'Fim de tarde');
    expect(evaluateRide(ride, data, T).grade).toBe('borderline');
    expect(evaluateRide(ride, data, { ...T, gustOkKmh: 45, gustBadKmh: 60 }).grade).toBe('ok');
  });
});
