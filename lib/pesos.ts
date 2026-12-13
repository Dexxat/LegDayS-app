import { iso, parse, todayAR } from '@/lib/dates';
import type { Routine } from '@/lib/types';

/** Un registro de peso, tal como viene de la tabla weight_logs. */
export type WeightLog = {
  id: string; exercise: string; exercise_key: string; weight: number; reps: number | null;
  logged_on: string; note: string | null; created_at: string;
};

export const PERIODS = [['semana', 'Última semana', 7], ['mes', 'Último mes', 30], ['anio', 'Último año', 365]] as const;
export type PeriodKey = (typeof PERIODS)[number][0];
export const isPeriod = (v: unknown): v is PeriodKey => PERIODS.some(([k]) => k === v);

export const exKey = (name: string) => name.trim().toLowerCase();

/** Peso con coma decimal y sin ceros de más: 42.5 → "42,5". */
export const fmtKg = (n: number) => `${Number(n.toFixed(2)).toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg`;

/** Acepta "42,5", "42.5" o "42"; devuelve null si no es un peso válido (0 a 1000 kg). */
export function parseWeight(raw: string): number | null {
  const v = raw.trim().replace(',', '.');
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(v)) return null;
  const n = Number(v);
  return n > 0 && n <= 1000 ? n : null;
}

/** Primer día incluido en el período (hoy cuenta como uno de los días). */
export function periodStart(p: PeriodKey, today = todayAR()) {
  const days = PERIODS.find(([k]) => k === p)![2];
  const d = parse(today); d.setDate(d.getDate() - (days - 1));
  return iso(d);
}

/** Los ejercicios de la rutina (sin repetir) y, al final, los que tienen pesos cargados pero ya no están en la rutina. */
export function exerciseList(routine: Routine, logs: WeightLog[]) {
  const seen = new Map<string, string>();
  routine.days.forEach((d) => d.exercises.forEach((e) => { if (e.name.trim() && !seen.has(exKey(e.name))) seen.set(exKey(e.name), e.name.trim()); }));
  const inRoutine = new Set(seen.keys());
  logs.forEach((l) => { if (!seen.has(l.exercise_key)) seen.set(l.exercise_key, l.exercise); });
  return [...seen].map(([key, name]) => ({ key, name, inRoutine: inRoutine.has(key) }));
}

const newer = (a: WeightLog, b: WeightLog) => a.logged_on > b.logged_on || (a.logged_on === b.logged_on && a.created_at > b.created_at);

/** El último peso cargado de cada ejercicio. */
export function lastByExercise(logs: WeightLog[]) {
  const out = new Map<string, WeightLog>();
  logs.forEach((l) => { const cur = out.get(l.exercise_key); if (!cur || newer(l, cur)) out.set(l.exercise_key, l); });
  return out;
}

export type Point = { day: string; weight: number; reps: number | null };

/** Un punto por día: el peso más alto de ese día (la mejor serie), ordenados por fecha. */
export function dailyPoints(logs: WeightLog[], from: string, to = todayAR()): Point[] {
  const best = new Map<string, Point>();
  logs.forEach((l) => {
    if (l.logged_on < from || l.logged_on > to) return;
    const w = Number(l.weight); const cur = best.get(l.logged_on);
    if (!cur || w > cur.weight) best.set(l.logged_on, { day: l.logged_on, weight: w, reps: l.reps });
  });
  return [...best.values()].sort((a, b) => a.day.localeCompare(b.day));
}

/** Resumen del período: primer y último peso, diferencia y máximo. */
export function periodSummary(points: Point[]) {
  if (!points.length) return null;
  const first = points[0].weight, last = points[points.length - 1].weight;
  return { first, last, diff: Number((last - first).toFixed(2)), max: Math.max(...points.map((p) => p.weight)), sessions: points.length };
}

/** Escala "linda" para el eje de pesos: múltiplos de 1, 2,5, 5, 10, 20... */
export function niceScale(min: number, max: number, ticks = 4) {
  if (min === max) { min = Math.max(0, min - 5); max = max + 5; }
  const raw = (max - min) / ticks;
  const steps = [1, 2.5, 5, 10, 20, 25, 50, 100];
  const step = steps.find((s) => s >= raw) ?? Math.ceil(raw / 100) * 100;
  const lo = Math.max(0, Math.floor(min / step) * step), hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(2)));
  return out;
}

/** Días entre dos fechas YYYY-MM-DD. */
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);
