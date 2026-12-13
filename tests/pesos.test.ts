import { describe, expect, it } from 'vitest';
import { dailyPoints, exerciseList, fmtKg, lastByExercise, niceScale, parseWeight, periodStart, periodSummary, type WeightLog } from '@/lib/pesos';

const log = (o: Partial<WeightLog>): WeightLog => ({
  id: Math.random().toString(), exercise: 'Hip thrust', exercise_key: 'hip thrust', weight: 40, reps: null,
  logged_on: '2026-12-10', note: null, created_at: '2026-12-10T12:00:00Z', ...o,
});

describe('parseWeight', () => {
  it('acepta coma y punto', () => { expect(parseWeight('42,5')).toBe(42.5); expect(parseWeight(' 42.5 ')).toBe(42.5); expect(parseWeight('60')).toBe(60); });
  it('rechaza vacío, cero, negativos, texto y más de 2 decimales', () =>
    ['', '0', '-5', 'abc', '42,555', '1001', '4 2'].forEach((v) => expect(parseWeight(v)).toBeNull()));
});

describe('fmtKg', () => {
  it('usa coma decimal y saca ceros', () => { expect(fmtKg(42.5)).toBe('42,5 kg'); expect(fmtKg(40)).toBe('40 kg'); });
});

describe('periodStart', () => {
  it('semana = hoy y los 6 días anteriores', () => expect(periodStart('semana', '2026-12-13')).toBe('2026-12-07'));
  it('mes = 30 días', () => expect(periodStart('mes', '2026-12-13')).toBe('2026-11-14'));
  it('año = 365 días', () => expect(periodStart('anio', '2026-12-13')).toBe('2025-12-14'));
});

describe('lastByExercise', () => {
  it('toma la fecha más reciente y, el mismo día, la última carga', () => {
    const m = lastByExercise([
      log({ weight: 50, logged_on: '2026-12-01' }),
      log({ weight: 45, logged_on: '2026-12-10', created_at: '2026-12-10T10:00:00Z' }),
      log({ weight: 47.5, logged_on: '2026-12-10', created_at: '2026-12-10T11:00:00Z' }),
      log({ exercise: 'Sentadilla', exercise_key: 'sentadilla', weight: 30 }),
    ]);
    expect(m.get('hip thrust')!.weight).toBe(47.5);
    expect(m.get('sentadilla')!.weight).toBe(30);
  });
});

describe('dailyPoints y periodSummary', () => {
  const logs = [
    log({ weight: 30, logged_on: '2026-11-01' }),             // fuera del período
    log({ weight: 40, logged_on: '2026-12-08' }),
    log({ weight: 45, logged_on: '2026-12-08', reps: 8 }),    // mejor serie del día
    log({ weight: 42.5, logged_on: '2026-12-12' }),
  ];
  const pts = dailyPoints(logs, '2026-12-07', '2026-12-13');
  it('un punto por día con el peso más alto, en orden', () =>
    expect(pts).toEqual([{ day: '2026-12-08', weight: 45, reps: 8 }, { day: '2026-12-12', weight: 42.5, reps: null }]));
  it('resumen', () => expect(periodSummary(pts)).toEqual({ first: 45, last: 42.5, diff: -2.5, max: 45, sessions: 2 }));
  it('sin datos no hay resumen', () => expect(periodSummary([])).toBeNull());
});

describe('exerciseList', () => {
  it('rutina sin repetir (mayúsculas y espacios) y después los que solo tienen pesos', () => {
    const routine = { days: [
      { day: 'Lunes', focus: '', exercises: [{ name: 'Hip thrust', sets: '', reps: '', rest: '', notes: '' }, { name: ' hip THRUST ', sets: '', reps: '', rest: '', notes: '' }] },
      { day: 'Jueves', focus: '', exercises: [{ name: 'Peso muerto', sets: '', reps: '', rest: '', notes: '' }] },
    ] };
    const list = exerciseList(routine, [log({}), log({ exercise: 'Prensa', exercise_key: 'prensa' })]);
    expect(list).toEqual([
      { key: 'hip thrust', name: 'Hip thrust', inRoutine: true },
      { key: 'peso muerto', name: 'Peso muerto', inRoutine: true },
      { key: 'prensa', name: 'Prensa', inRoutine: false },
    ]);
  });
});

describe('niceScale', () => {
  it('cubre el rango con pasos redondos', () => {
    const t = niceScale(42.5, 60);
    expect(t[0]).toBeLessThanOrEqual(42.5); expect(t[t.length - 1]).toBeGreaterThanOrEqual(60);
    expect(t).toEqual([40, 45, 50, 55, 60]);
  });
  it('un solo valor no rompe la escala', () => expect(niceScale(40, 40).length).toBeGreaterThan(1));
});
