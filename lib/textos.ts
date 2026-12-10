import { fmtDateLong, money, reminderDate, todayAR } from '@/lib/dates';

/**
 * Textos de los avisos a las alumnas. Son los mismos para el mail, para el botón
 * "Avisar por WhatsApp" y para la API de Meta (que usa estas mismas plantillas aprobadas).
 */
export const site = () => (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.legdays.app').replace(/^https?:\/\//, '').replace(/\/$/, '');
export const siteUrl = () => `https://${site()}`;
export const firstName = (n: string) => (n || '').trim().split(' ')[0];

export const KIND_WORD = { rutina: 'Tu rutina', dieta: 'Tu dieta', calendario: 'Tu agenda semanal' } as const;
export type UpdateKind = keyof typeof KIND_WORD;

export const TEXTS = {
  actualizacion: (p: string[]) => `Hola ${p[0]}! ${p[1]} en LegDay fue actualizada. Entrá a ${p[2]} para verla.`,
  recordatorio: (p: string[]) => `Hola ${p[0]}! Te recordamos que tu cuota de LegDay (${p[1]}) vence el ${p[2]}. ¡Gracias!`,
  vencida: (p: string[]) => `Hola ${p[0]}! Te recordamos que tu cuota de LegDay (${p[1]}) venció el ${p[2]}. Cuando puedas, avisame así la registro. ¡Gracias!`,
  pago: (p: string[]) => `Hola ${p[0]}! Recibimos tu pago de ${p[1]}. Tu próximo vencimiento es el ${p[2]}. ¡Gracias!`,
  bienvenida: (p: string[]) => `Hola ${p[0]}! Bienvenida a LegDay. Tu usuario es ${p[1]}. Entrá a ${p[2]} para ver tu rutina, tu dieta y tus horarios.`,
} as const;
export type AvisoKind = keyof typeof TEXTS;

export const SUBJECTS: Record<AvisoKind, (p: string[]) => string> = {
  actualizacion: (p) => `${p[1]} en LegDay fue actualizada`,
  recordatorio: (p) => `Tu cuota de LegDay vence el ${p[2]}`,
  vencida: (p) => `Tu cuota de LegDay venció el ${p[2]}`,
  pago: () => 'Recibimos tu pago de LegDay',
  bienvenida: () => 'Bienvenida a LegDay',
};

type S = { full_name: string };
export const updateParams = (s: S, kind: UpdateKind) => [firstName(s.full_name), KIND_WORD[kind], site()];
export const reminderParams = (s: S & { fee: number; next_due: string }) => [firstName(s.full_name), money(s.fee), fmtDateLong(s.next_due)];
export const paymentParams = (s: S, amount: number, nextDue: string) => [firstName(s.full_name), money(amount), fmtDateLong(nextDue)];
export const welcomeParams = (s: S & { username: string }) => [firstName(s.full_name), s.username, site()];

/** Lo que necesita el botón "Avisar por WhatsApp" de cada alumna. */
export type WaNotice = { studentId: string; name: string; phone: string | null; type: AvisoKind; text: string; done?: boolean };
export const waNotice = (s: S & { id: string; phone: string | null }, type: AvisoKind, params: string[], done = false): WaNotice =>
  ({ studentId: s.id, name: s.full_name, phone: s.phone, type, text: TEXTS[type](params), done });

export type SentLog = { student_id: string; type: string; created_at: string };

/**
 * Botón de recordatorio de cuota para una alumna: aparece desde 2 días hábiles antes del vencimiento
 * ("vence el...") y sigue si ya venció ("venció el..."). Marca "Avisada" si ya se tocó el botón
 * desde que empezó el período de aviso.
 */
export function reminderNotice(
  s: S & { id: string; phone: string | null; fee: number; next_due: string | null },
  holidays: Set<string>, log: SentLog[], today = todayAR(),
): WaNotice | null {
  if (!s.next_due) return null;
  const from = reminderDate(s.next_due, holidays);
  if (today < from) return null;
  const type: AvisoKind = today > s.next_due ? 'vencida' : 'recordatorio';
  const done = log.some((m) => m.student_id === s.id && m.type === type && m.created_at.slice(0, 10) >= from);
  return waNotice(s, type, reminderParams({ ...s, next_due: s.next_due }), done);
}
