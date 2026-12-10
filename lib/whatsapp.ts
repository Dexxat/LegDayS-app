import { createServiceClient, type Profile } from '@/lib/supabase/server';
import { describeError } from '@/lib/whatsapp-status';
import { normalizePhone } from '@/lib/phone';
import { TEXTS } from '@/lib/textos';

export { normalizePhone } from '@/lib/phone';

/**
 * Envío AUTOMÁTICO por la API de WhatsApp de Meta (WhatsApp Business Cloud API).
 *
 * Hoy está APAGADO: los avisos salen por mail y la entrenadora manda el WhatsApp con el botón
 * "Avisar por WhatsApp" (link wa.me con el texto ya escrito). Para prenderlo más adelante:
 * número propio registrado en Meta, plantillas aprobadas y en Vercel WHATSAPP_API_ENABLED=true
 * (además de WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_VERIFY_TOKEN y WHATSAPP_APP_SECRET).
 *
 * Plantillas a crear en Meta (WhatsApp Manager > Plantillas de mensajes), categoría "Utilidad",
 * idioma Español (ARG). Las variables {{1}}, {{2}}... van en este orden y el texto es el de lib/textos.ts.
 */
export const TEMPLATES = {
  actualizacion: { name: 'legday_actualizacion', body: TEXTS.actualizacion },
  recordatorio: { name: 'legday_recordatorio_cuota', body: TEXTS.recordatorio },
  pago: { name: 'legday_pago_recibido', body: TEXTS.pago },
  bienvenida: { name: 'legday_bienvenida', body: TEXTS.bienvenida },
} as const;
export type TemplateKind = keyof typeof TEMPLATES;

/** La API de Meta solo se usa si está prendida a propósito. */
export const isApiEnabled = () => process.env.WHATSAPP_API_ENABLED === 'true';
/** Modo prueba: los mensajes se registran en el historial como "simulado" pero no se envían. */
export const isDryRun = () => process.env.WHATSAPP_DRY_RUN === 'true';

type SendResult = { ok: boolean; id?: string; simulated?: boolean; error?: string };

async function sendTemplate(to: string, kind: TemplateKind, params: string[]): Promise<SendResult> {
  if (isDryRun()) return { ok: true, id: 'dry-run', simulated: true };
  const v = process.env.WHATSAPP_API_VERSION || 'v21.0';
  const res = await fetch(`https://graph.facebook.com/${v}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: normalizePhone(to),
      type: 'template',
      template: {
        name: TEMPLATES[kind].name,
        language: { code: process.env.WHATSAPP_LANG || 'es_AR' },
        components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
      },
    }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) return { ok: false, error: describeError(json?.error?.code, json?.error?.error_data?.details || json?.error?.message || `HTTP ${res.status}`) };
  return { ok: true, id: json?.messages?.[0]?.id as string };
}

/**
 * Envía por la API de Meta y deja registro en el historial (también si falla).
 * Si la API está apagada no hace nada y devuelve false.
 * Devuelve true solo si Meta aceptó el mensaje; la entrega real la confirma después el webhook.
 */
export async function sendWhatsApp(student: Pick<Profile, 'id' | 'phone' | 'full_name'>, kind: TemplateKind, params: string[]) {
  if (!isApiEnabled()) return false;
  const db = createServiceClient();
  const body = TEMPLATES[kind].body(params);
  if (!student.phone) {
    await db.from('messages').insert({ student_id: student.id, type: kind, body, channel: 'whatsapp', status: 'error', error: 'La alumna no tiene WhatsApp cargado' });
    return false;
  }
  const r = await sendTemplate(student.phone, kind, params);
  await db.from('messages').insert({
    student_id: student.id, type: kind, body, channel: 'whatsapp',
    status: r.ok ? (r.simulated ? 'simulado' : 'sent') : 'error',
    wa_message_id: r.ok ? r.id : null,
    error: r.ok ? null : r.error,
  });
  return r.ok && !r.simulated;
}
