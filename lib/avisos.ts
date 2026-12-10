import { createServiceClient, type Profile } from '@/lib/supabase/server';
import { reminderDate, todayAR } from '@/lib/dates';
import { isEmailDryRun, isValidEmail, sendEmail } from '@/lib/email';
import { sendWhatsApp, type TemplateKind } from '@/lib/whatsapp';
import {
  SUBJECTS, TEXTS, paymentParams, reminderParams, updateParams, waNotice, welcomeParams,
  type AvisoKind, type UpdateKind, type WaNotice,
} from '@/lib/textos';

/**
 * Avisos a las alumnas. Cada aviso sale:
 * - por MAIL automático (si la alumna tiene mail cargado),
 * - por WHATSAPP con el botón "Avisar por WhatsApp" que ve la entrenadora (link wa.me con el texto listo),
 * - y por la API de Meta solo si se prende más adelante (WHATSAPP_API_ENABLED=true).
 */

type Student = Pick<Profile, 'id' | 'full_name' | 'phone' | 'email'>;
/** emailed: el mail salió · whatsapp: salió por la API de Meta (solo si está prendida). */
export type Outcome = { emailed: boolean; noEmail: boolean; failed: boolean; whatsapp: boolean };

/** Manda el aviso por mail (y por la API de WhatsApp si está prendida) y lo deja en el historial. */
export async function notify(s: Student, kind: AvisoKind, params: string[]): Promise<Outcome> {
  const db = createServiceClient();
  const text = TEXTS[kind](params);
  const out: Outcome = { emailed: false, noEmail: !isValidEmail(s.email), failed: false, whatsapp: false };
  if (!out.noEmail) {
    const r = await sendEmail(s.email!, SUBJECTS[kind](params), text);
    await db.from('messages').insert({
      student_id: s.id, type: kind, body: text, channel: 'email',
      status: r.ok ? (r.simulated ? 'simulado' : 'sent') : 'error', error: r.ok ? null : r.error,
    });
    out.emailed = r.ok && !r.simulated;
    out.failed = !r.ok;
  }
  if (kind !== 'vencida') out.whatsapp = await sendWhatsApp(s, kind as TemplateKind, params);
  return out;
}

/** Corre varios envíos a la vez (de a pocos, para no saturar al proveedor de mails). */
async function inBatches<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>) {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

export type NotifySummary = { total: number; emailed: number; noEmail: number; failed: number; notices: WaNotice[] };

/** Texto corto para el cartel verde después de guardar. */
export function summaryNote(r: Pick<NotifySummary, 'total' | 'emailed' | 'noEmail' | 'failed'>) {
  const alumnas = (n: number) => `${n} ${n === 1 ? 'alumna' : 'alumnas'}`;
  if (!r.total) return '';
  if (isEmailDryRun()) return 'Modo prueba: los mails no se enviaron. Avisá por WhatsApp con los botones.';
  const parts: string[] = [];
  if (r.emailed) parts.push(`Mail enviado a ${alumnas(r.emailed)}.`);
  if (r.failed) parts.push(`El mail no salió para ${alumnas(r.failed)} (mirá el motivo en Avisos).`);
  if (r.noEmail) parts.push(`${r.noEmail === r.total && r.total > 1 ? 'Ninguna tiene' : r.noEmail === 1 ? '1 alumna no tiene' : `${r.noEmail} alumnas no tienen`} mail cargado.`);
  parts.push('Avisá por WhatsApp con los botones.');
  return parts.join(' ');
}

const STUDENT_COLS = 'id, full_name, phone, email';

/** Marca la actualización en el perfil de cada alumna, le manda el mail y arma los botones de WhatsApp. */
export async function notifyUpdate(studentIds: string[], kind: UpdateKind): Promise<NotifySummary> {
  const empty = { total: 0, emailed: 0, noEmail: 0, failed: 0, notices: [] };
  if (!studentIds.length) return empty;
  const db = createServiceClient();
  await db.from('profiles').update({ [`updated_${kind}`]: new Date().toISOString() }).in('id', studentIds);
  const { data } = await db.from('profiles').select(STUDENT_COLS).in('id', studentIds).order('full_name');
  const students = (data || []) as Student[];
  const results = await inBatches(students, 3, (s) => notify(s, 'actualizacion', updateParams(s, kind)));
  return {
    total: students.length,
    emailed: results.filter((r) => r.emailed).length,
    noEmail: results.filter((r) => r.noEmail).length,
    failed: results.filter((r) => r.failed).length,
    notices: students.map((s) => waNotice(s, 'actualizacion', updateParams(s, kind))),
  };
}

export async function sendWelcome(s: Student & Pick<Profile, 'username'>) {
  return notify(s, 'bienvenida', welcomeParams(s));
}

export async function sendPaymentReceipt(s: Student, amount: number, nextDue: string) {
  return notify(s, 'pago', paymentParams(s, amount, nextDue));
}

export async function loadHolidays() {
  const db = createServiceClient();
  const { data } = await db.from('holidays').select('day');
  return new Set((data || []).map((h: any) => h.day as string));
}

/**
 * Recordatorio de cuota por mail: 2 días hábiles antes del vencimiento. Lo corre la tarea diaria.
 * Si el día del aviso cae justo cuando la web no corrió, se manda igual hasta el día del vencimiento.
 */
export async function runReminders() {
  const db = createServiceClient();
  const holidays = await loadHolidays();
  const today = todayAR();
  const { data: students } = await db.from('profiles').select('*').eq('role', 'alumna').eq('active', true).not('next_due', 'is', null);
  const due = ((students || []) as Profile[]).filter((s) =>
    today >= reminderDate(s.next_due!, holidays) && today <= s.next_due! && s.reminder_sent_for !== s.next_due);
  let sent = 0;
  await inBatches(due, 3, async (s) => {
    const r = await notify(s, 'recordatorio', reminderParams(s as Profile & { next_due: string }));
    if (r.emailed || r.whatsapp) { await db.from('profiles').update({ reminder_sent_for: s.next_due }).eq('id', s.id); sent++; }
  });
  return sent;
}
