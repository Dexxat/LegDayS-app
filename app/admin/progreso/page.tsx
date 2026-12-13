import Link from 'next/link';
import Flash from '@/components/Flash';
import ProgressView from '@/components/ProgressView';
import { createClient } from '@/lib/supabase/server';
import { fmtDate } from '@/lib/dates';
import { emptyRoutine, type Routine } from '@/lib/types';
import type { WeightLog } from '@/lib/pesos';

export default async function Progreso({ searchParams: sp }: { searchParams: Promise<{ alumna?: string; ej?: string; periodo?: string; ok?: string; error?: string }> }) {
  const searchParams = await sp;
  const supabase = await createClient();
  const { data: st } = await supabase.from('profiles').select('id, full_name').eq('role', 'alumna').eq('active', true).order('full_name');
  const students = st || [];
  const sel = students.find((s: any) => s.id === searchParams.alumna);

  if (!sel) {
    // Sin alumna elegida: lista con la última carga de cada una.
    const { data: recent } = await supabase.from('weight_logs').select('student_id, logged_on').order('logged_on', { ascending: false }).limit(2000);
    const lastDay = new Map<string, string>();
    (recent || []).forEach((r: any) => { if (!lastDay.has(r.student_id)) lastDay.set(r.student_id, r.logged_on); });
    return (
      <>
        <div className="page-head"><div><h1>Pesos</h1><p className="muted">Lo que levanta cada alumna en cada ejercicio, y cómo evoluciona.</p></div></div>
        <Flash sp={searchParams} />
        <section className="panel"><div className="list">
          {students.map((s: any) => (
            <Link key={s.id} className="row ex-last" href={`/admin/progreso?alumna=${s.id}`}>
              <span className="t">{s.full_name}</span>
              <span className="muted" style={{ fontSize: '.85rem' }}>{lastDay.has(s.id) ? `Última carga: ${fmtDate(lastDay.get(s.id)!)}` : 'Sin pesos cargados'}</span>
            </Link>))}
          {!students.length && <p className="empty">No hay alumnas activas.</p>}
        </div></section>
      </>
    );
  }

  const [{ data: r }, { data: logs }, { data: ex }] = await Promise.all([
    supabase.from('routines').select('data').eq('student_id', sel.id).maybeSingle(),
    supabase.from('weight_logs').select('*').eq('student_id', sel.id).order('logged_on'),
    supabase.from('exercises').select('name').order('name'),
  ]);
  const routine: Routine = r?.data || emptyRoutine();
  return (
    <>
      <div className="page-head">
        <div><Link className="link-btn" href="/admin/progreso">← Todas las alumnas</Link><h1>Pesos de {sel.full_name}</h1>
          <p className="muted">Podés cargar pesos por ella (por ejemplo, durante la clase). Ella ve lo mismo en su panel.</p></div>
        <form className="field" action="/admin/progreso" style={{ minWidth: 220 }}>
          <span>Cambiar de alumna</span>
          <select className="input" name="alumna" defaultValue={sel.id}>{students.map((s: any) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>
          <button className="btn sm" type="submit">Ver</button>
        </form>
      </div>
      <ProgressView studentId={sel.id} routine={routine} logs={(logs || []) as WeightLog[]} libraryNames={(ex || []).map((e: any) => e.name)}
        base={`/admin/progreso?alumna=${sel.id}`} forCoach sp={searchParams} />
    </>
  );
}
