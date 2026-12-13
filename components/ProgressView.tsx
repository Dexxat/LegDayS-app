import Link from 'next/link';
import Flash from '@/components/Flash';
import WeightChart from '@/components/WeightChart';
import { deleteWeight, logWeight } from '@/app/pesos-actions';
import { fmtDate, fmtDateLong, todayAR } from '@/lib/dates';
import { PERIODS, dailyPoints, exerciseList, fmtKg, isPeriod, lastByExercise, periodStart, periodSummary, type PeriodKey, type WeightLog } from '@/lib/pesos';
import type { Routine } from '@/lib/types';

const SHOWN = 8;

type Props = {
  studentId: string; routine: Routine; logs: WeightLog[]; libraryNames: string[];
  /** Dirección de esta vista sin ?ej ni ?periodo, por ejemplo /mi-panel?ver=progreso */
  base: string; forCoach?: boolean;
  sp: { ej?: string; periodo?: string; ok?: string; error?: string };
};

/** Pesos por ejercicio: carga manual, último peso de cada uno y evolución en la última semana, mes o año. */
export default function ProgressView({ studentId, routine, logs, libraryNames, base, forCoach, sp }: Props) {
  const today = todayAR();
  const exercises = exerciseList(routine, logs);
  const last = lastByExercise(logs);
  const periodo: PeriodKey = isPeriod(sp.periodo) ? sp.periodo : 'mes';
  // Ejercicio abierto: el pedido, o el último que tuvo una carga.
  const recent = [...last.values()].sort((a, b) => (a.logged_on + a.created_at < b.logged_on + b.created_at ? 1 : -1))[0];
  const selKey = exercises.some((e) => e.key === sp.ej) ? sp.ej! : recent?.exercise_key ?? exercises[0]?.key;
  const sel = exercises.find((e) => e.key === selKey);
  const selLogs = logs.filter((l) => l.exercise_key === selKey);
  const from = periodStart(periodo, today);
  const points = dailyPoints(selLogs, from, today);
  const sum = periodSummary(points);
  const rows = selLogs.filter((l) => l.logged_on >= from).sort((a, b) => (a.logged_on + a.created_at < b.logged_on + b.created_at ? 1 : -1));
  const href = (q: Record<string, string>) => `${base}&${new URLSearchParams(q)}`;
  const suggestions = [...new Set([...exercises.map((e) => e.name), ...libraryNames])];
  const who = forCoach ? 'la alumna' : 'vos';

  return (
    <div className="stack">
      <Flash sp={sp} />

      <section className="panel">
        <div><h2>Cargar peso</h2><p className="muted" style={{ marginTop: '.2rem' }}>Anotá el peso que levantaste en la serie más pesada. Podés cargar varias series el mismo día: el gráfico toma la más alta.</p></div>
        <form action={logWeight} className="grid-form">
          {forCoach && <input type="hidden" name="student_id" value={studentId} />}
          <input type="hidden" name="periodo" value={periodo} />
          <label className="field" style={{ gridColumn: 'span 2' }}><span>Ejercicio</span>
            <input className="input" name="exercise" list="pesos-ej" defaultValue={sel?.name ?? ''} required maxLength={120} autoComplete="off" />
            <datalist id="pesos-ej">{suggestions.map((n) => <option key={n} value={n} />)}</datalist></label>
          <label className="field"><span>Peso (kg)</span><input className="input num" name="weight" inputMode="decimal" placeholder="42,5" pattern="\d{1,4}([.,]\d{1,2})?" required /></label>
          <label className="field"><span>Repeticiones <span className="muted">(opcional)</span></span><input className="input num" name="reps" type="number" min={1} max={200} /></label>
          <label className="field"><span>Fecha</span><input className="input" name="logged_on" type="date" defaultValue={today} max={today} required /></label>
          <label className="field"><span>Nota <span className="muted">(opcional)</span></span><input className="input" name="note" maxLength={200} placeholder="Ej.: con banda" /></label>
          <div><button className="btn primary" type="submit">Guardar peso</button></div>
        </form>
      </section>

      <div className="progress-cols">
        <section className="panel">
          <h2>Último peso por ejercicio</h2>
          {exercises.length ? <div className="list">{exercises.map((e) => {
            const l = last.get(e.key);
            return (
              <Link key={e.key} className="row ex-last" href={href({ ej: e.key, periodo })} aria-current={e.key === selKey ? 'true' : undefined}>
                <span style={{ minWidth: 0 }}><span className="t">{e.name}</span>{!e.inRoutine && <span className="muted" style={{ fontSize: '.78rem' }}> · fuera de la rutina</span>}</span>
                {l ? <span className="num" style={{ textAlign: 'right' }}><strong>{fmtKg(Number(l.weight))}</strong>{l.reps ? ` × ${l.reps}` : ''}<br /><span className="muted" style={{ fontSize: '.78rem' }}>{fmtDate(l.logged_on)}</span></span>
                  : <span className="muted" style={{ fontSize: '.85rem' }}>Sin cargar</span>}
              </Link>);
          })}</div> : <p className="empty">Todavía no hay ejercicios en la rutina ni pesos cargados.</p>}
        </section>

        <section className="panel">
          {sel ? <>
            <div className="panel-head">
              <div style={{ minWidth: 0 }}><span className="label">Evolución</span><h2>{sel.name}</h2></div>
              <div className="chips" role="group" aria-label="Período">
                {PERIODS.map(([k, l]) => <Link key={k} className="chip" href={href({ ej: sel.key, periodo: k })} aria-pressed={k === periodo}>{l}</Link>)}
              </div>
            </div>
            {sum ? <>
              <div className="kpis kpis-3">
                <div className="kpi"><span className="label">Último</span><span className="v">{fmtKg(sum.last)}</span></div>
                <div className="kpi"><span className="label">Cambio</span><span className="v">{sum.diff > 0 ? '+' : sum.diff < 0 ? '−' : ''}{fmtKg(Math.abs(sum.diff))}</span><span className="s">desde {fmtKg(sum.first)}</span></div>
                <div className="kpi"><span className="label">Máximo</span><span className="v">{fmtKg(sum.max)}</span><span className="s">{sum.sessions} {sum.sessions === 1 ? 'día cargado' : 'días cargados'}</span></div>
              </div>
              <WeightChart points={points} from={from} to={today} />
            </> : <p className="empty">{last.get(sel.key)
              ? `No hay pesos cargados en este período. El último fue ${fmtKg(Number(last.get(sel.key)!.weight))} el ${fmtDateLong(last.get(sel.key)!.logged_on)}.`
              : `Todavía no hay pesos de este ejercicio. Cuando ${who === 'vos' ? 'cargues' : 'se cargue'} el primero, acá vas a ver cómo evoluciona.`}</p>}

            {rows.length > 0 && <WeightTable rows={rows.slice(0, SHOWN)} studentId={studentId} periodo={periodo} forCoach={forCoach} />}
            {rows.length > SHOWN && <details className="more">
              <summary className="link-btn">Ver {rows.length - SHOWN} {rows.length - SHOWN === 1 ? 'registro anterior' : 'registros anteriores'}</summary>
              <WeightTable rows={rows.slice(SHOWN)} studentId={studentId} periodo={periodo} forCoach={forCoach} />
            </details>}
          </> : <p className="empty">Cargá un peso para empezar a ver la evolución.</p>}
        </section>
      </div>
    </div>
  );
}

function WeightTable({ rows, studentId, periodo, forCoach }: { rows: WeightLog[]; studentId: string; periodo: PeriodKey; forCoach?: boolean }) {
  return (
    <div className="tbl-wrap"><table>
      <thead><tr><th>Fecha</th><th className="r">Peso</th><th className="r">Reps</th><th>Nota</th><th /></tr></thead>
      <tbody>{rows.map((l) => (
        <tr key={l.id}>
          <td>{fmtDateLong(l.logged_on)}</td><td className="r num nw">{fmtKg(Number(l.weight))}</td><td className="r num">{l.reps ?? '—'}</td>
          <td className="muted">{l.note}</td>
          <td className="r"><form action={deleteWeight}>
            <input type="hidden" name="id" value={l.id} />{forCoach && <input type="hidden" name="student_id" value={studentId} />}
            <input type="hidden" name="periodo" value={periodo} />
            <button className="link-btn" type="submit" aria-label={`Borrar el registro del ${fmtDateLong(l.logged_on)}`}>Borrar</button></form></td>
        </tr>))}</tbody></table></div>
  );
}
