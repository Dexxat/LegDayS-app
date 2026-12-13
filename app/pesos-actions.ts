'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createServiceClient, getCurrentProfile, type Profile } from '@/lib/supabase/server';
import { todayAR } from '@/lib/dates';
import { exKey, isPeriod, parseWeight } from '@/lib/pesos';

/** Vuelve a la vista de pesos de esa alumna, con el ejercicio abierto. El destino lo arma el servidor, no el formulario. */
function backTo(me: Profile, studentId: string, ex: string, periodo: string, kind: 'ok' | 'error', msg: string): never {
  const q = new URLSearchParams();
  if (me.role === 'admin') q.set('alumna', studentId); else q.set('ver', 'progreso');
  if (ex) q.set('ej', exKey(ex));
  if (isPeriod(periodo)) q.set('periodo', periodo);
  q.set(kind, msg);
  redirect(`${me.role === 'admin' ? '/admin/progreso' : '/mi-panel'}?${q}`);
}

/** Quién puede cargar: la alumna para sí misma, o la entrenadora para cualquier alumna. */
async function whoFor(formData: FormData) {
  const me = await getCurrentProfile();
  if (!me) redirect('/login');
  if (me.role === 'alumna') {
    if (!me.active) redirect('/salir?motivo=pausada');
    return { me, studentId: me.id };
  }
  return { me, studentId: String(formData.get('student_id') || '') };
}

export async function logWeight(formData: FormData) {
  const { me, studentId } = await whoFor(formData);
  const exercise = String(formData.get('exercise') || '').trim().slice(0, 120);
  const periodo = String(formData.get('periodo') || '');
  const go = (kind: 'ok' | 'error', msg: string) => backTo(me, studentId, exercise, periodo, kind, msg);

  const db = createServiceClient();
  if (me.role === 'admin') {
    const { data: st } = await db.from('profiles').select('role').eq('id', studentId).maybeSingle();
    if (!st || st.role !== 'alumna') redirect('/admin/progreso?error=' + encodeURIComponent('No se encontró la alumna.'));
  }
  if (!exercise) go('error', 'Elegí el ejercicio.');
  const weight = parseWeight(String(formData.get('weight') || ''));
  if (weight === null) go('error', 'El peso tiene que ser un número en kg, por ejemplo 42,5.');
  const repsRaw = String(formData.get('reps') || '').trim();
  const reps = repsRaw ? Number(repsRaw) : null;
  if (reps !== null && !(Number.isInteger(reps) && reps >= 1 && reps <= 200)) go('error', 'Las repeticiones tienen que ser un número entero entre 1 y 200.');
  const today = todayAR();
  const loggedOn = String(formData.get('logged_on') || '') || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(loggedOn) || loggedOn > today || loggedOn < '2020-01-01') go('error', 'La fecha no es válida (no puede ser futura).');
  const note = String(formData.get('note') || '').trim().slice(0, 200) || null;

  const { error } = await db.from('weight_logs').insert({ student_id: studentId, exercise, weight, reps, logged_on: loggedOn, note, created_by: me.id });
  if (error) go('error', 'No se pudo guardar el peso: ' + error.message);
  revalidatePath('/mi-panel'); revalidatePath('/admin/progreso');
  go('ok', `Guardado: ${exercise}, ${String(weight).replace('.', ',')} kg.`);
}

export async function deleteWeight(formData: FormData) {
  const { me, studentId } = await whoFor(formData);
  const id = String(formData.get('id') || '');
  const periodo = String(formData.get('periodo') || '');
  const db = createServiceClient();
  const { data: row } = await db.from('weight_logs').select('student_id, exercise').eq('id', id).maybeSingle();
  // La alumna solo borra lo suyo; la entrenadora, de la alumna que está mirando.
  if (!row || row.student_id !== studentId) backTo(me, studentId, '', periodo, 'error', 'No se encontró ese registro.');
  const { error } = await db.from('weight_logs').delete().eq('id', id);
  if (error) backTo(me, studentId, row.exercise, periodo, 'error', 'No se pudo borrar: ' + error.message);
  revalidatePath('/mi-panel'); revalidatePath('/admin/progreso');
  backTo(me, studentId, row.exercise, periodo, 'ok', 'Registro borrado.');
}
