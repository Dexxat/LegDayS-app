import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Estados de un mensaje en la tabla `messages`:
 * - simulado: modo prueba (WHATSAPP_DRY_RUN=true), nunca salió.
 * - sent: Meta aceptó el pedido. Todavía NO significa que le llegó a la alumna.
 * - delivered / read: Meta confirmó por webhook que llegó / que lo leyó.
 * - failed: Meta avisó por webhook que no lo pudo entregar (el motivo queda en `error`).
 * - error: Meta rechazó el pedido en el momento.
 */
export type WaStatus = 'simulado' | 'sent' | 'delivered' | 'read' | 'failed' | 'error';

const RANK: Record<string, number> = { simulado: 0, sent: 1, delivered: 2, read: 3, failed: 4, error: 4 };

/** Meta puede mandar los avisos desordenados: nunca volver de "leído" a "entregado". */
export function shouldUpdate(current: string, next: string) {
  return (RANK[next] ?? -1) > (RANK[current] ?? -1);
}

/** Verifica que el aviso venga de Meta (firma HMAC-SHA256 con el App Secret de la app). */
export function verifySignature(raw: Buffer | string, header: string | null, appSecret: string | undefined) {
  if (!appSecret || !header || !header.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(raw).digest();
  const got = Buffer.from(header.slice(7), 'hex');
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Motivos más comunes por los que Meta no entrega un mensaje, explicados para la entrenadora. */
const ERRORS: Record<number, string> = {
  190: 'El token de WhatsApp venció o no es válido. Generá un token permanente y cargalo en Vercel (WHATSAPP_TOKEN).',
  130472: 'Meta no lo entregó por una prueba interna suya (no se cobra). Se puede volver a intentar más tarde.',
  131021: 'El número de la alumna es el mismo que envía los mensajes.',
  131026: 'No se pudo entregar: el número no tiene WhatsApp o está mal cargado, o la alumna tiene WhatsApp desactualizado o sin aceptar las condiciones nuevas.',
  131030: 'El número no está en la lista de destinatarios de prueba de Meta: estás usando el número de prueba en vez del número propio.',
  131031: 'La cuenta de WhatsApp Business está bloqueada o restringida. Revisá los avisos en WhatsApp Manager.',
  131042: 'Problema de pago: falta un medio de pago válido en WhatsApp Manager → Configuración de pagos.',
  131049: 'Meta frenó el mensaje para no saturar a la alumna. Probá más tarde.',
  131050: 'La alumna pidió no recibir mensajes de este número.',
  131056: 'Demasiados mensajes seguidos al mismo número. Esperá unos minutos.',
  132000: 'La cantidad de datos no coincide con la plantilla aprobada en Meta.',
  132001: 'La plantilla no existe en ese idioma o todavía no está aprobada (revisá WHATSAPP_LANG y WhatsApp Manager → Plantillas).',
  132015: 'Meta pausó la plantilla por baja calidad. Revisala en WhatsApp Manager → Plantillas.',
  132016: 'Meta desactivó la plantilla. Hay que crear una nueva y esperar la aprobación.',
  133010: 'El número de WhatsApp Business no está registrado en la API. Registralo en Meta → WhatsApp → API Setup.',
};

export function describeError(code: number | undefined, fallback?: string) {
  const known = code != null ? ERRORS[code] : undefined;
  const text = known || fallback || 'Meta no informó el motivo.';
  return code != null ? `${text} (código ${code})` : text;
}

export type StatusUpdate = { id: string; status: 'sent' | 'delivered' | 'read' | 'failed'; at: string; error: string | null };

/** Saca los cambios de estado del aviso que manda Meta (entry → changes → value → statuses). */
export function parseStatuses(payload: any): StatusUpdate[] {
  const out: StatusUpdate[] = [];
  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      for (const s of change?.value?.statuses ?? []) {
        if (!s?.id || !['sent', 'delivered', 'read', 'failed'].includes(s.status)) continue;
        const ts = Number(s.timestamp);
        const e = s.errors?.[0];
        out.push({
          id: String(s.id),
          status: s.status,
          at: Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000).toISOString() : new Date().toISOString(),
          error: s.status === 'failed' ? describeError(e?.code, e?.error_data?.details || e?.message || e?.title) : null,
        });
      }
    }
  }
  return out;
}
