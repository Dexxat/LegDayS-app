import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { parseStatuses, shouldUpdate, verifySignature } from '@/lib/whatsapp-status';

export const dynamic = 'force-dynamic';

/**
 * Webhook de WhatsApp (Meta → Webhooks → Callback URL: https://www.legdays.app/api/whatsapp/webhook).
 * Meta avisa acá si cada mensaje se entregó, se leyó o falló, y lo anotamos en el historial.
 */

/** Meta llama una vez con GET para comprobar la dirección (token de verificación). */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const token = process.env.WHATSAPP_VERIFY_TOKEN;
  if (token && q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === token) {
    return new Response(q.get('hub.challenge') || '', { status: 200 });
  }
  return new Response('No autorizado', { status: 403 });
}

/** Cada cambio de estado llega con POST, firmado con el App Secret de la app de Meta. */
export async function POST(req: Request) {
  const raw = Buffer.from(await req.arrayBuffer());
  if (!verifySignature(raw, req.headers.get('x-hub-signature-256'), process.env.WHATSAPP_APP_SECRET)) {
    return new Response('No autorizado', { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw.toString('utf8')); } catch { return new Response('JSON inválido', { status: 400 }); }

  const updates = parseStatuses(payload);
  if (!updates.length) return NextResponse.json({ ok: true, updated: 0 });

  const db = createServiceClient();
  const { data: rows } = await db.from('messages').select('id, status, wa_message_id').in('wa_message_id', Array.from(new Set(updates.map((u) => u.id))));
  let updated = 0;
  for (const u of updates) {
    const row = (rows || []).find((r: any) => r.wa_message_id === u.id);
    if (!row || !shouldUpdate(row.status, u.status)) continue;
    const patch: Record<string, unknown> = { status: u.status, status_at: u.at };
    if (u.error) patch.error = u.error;
    let { error } = await db.from('messages').update(patch).eq('id', row.id);
    if (error && /status_at/.test(error.message)) {
      // Falta correr supabase/whatsapp-estados.sql: guardamos el estado igual, sin la hora.
      delete patch.status_at;
      ({ error } = await db.from('messages').update(patch).eq('id', row.id));
    }
    if (!error) { row.status = u.status; updated++; }
  }
  // Siempre 200 si la firma es válida: si no, Meta reintenta el mismo aviso durante días.
  return NextResponse.json({ ok: true, updated });
}
