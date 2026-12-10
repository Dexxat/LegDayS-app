/**
 * Webhook de estados de WhatsApp: solo acepta avisos firmados por Meta, y anota en el historial
 * si cada mensaje se entregó, se leyó o falló (con el motivo explicado).
 */
import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeError, parseStatuses, shouldUpdate, verifySignature } from '@/lib/whatsapp-status';

const SECRET = 'app-secret-de-prueba';
const sign = (body: string, secret = SECRET) => 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
const payload = (statuses: any[]) => ({ object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field: 'messages', value: { statuses } }] }] });

describe('verifySignature', () => {
  const body = JSON.stringify(payload([]));
  it('acepta la firma correcta', () => expect(verifySignature(body, sign(body), SECRET)).toBe(true));
  it('rechaza otra clave', () => expect(verifySignature(body, sign(body, 'otra'), SECRET)).toBe(false));
  it('rechaza el cuerpo modificado', () => expect(verifySignature(body + ' ', sign(body), SECRET)).toBe(false));
  it('rechaza sin firma', () => expect(verifySignature(body, null, SECRET)).toBe(false));
  it('rechaza si falta el App Secret', () => expect(verifySignature(body, sign(body), undefined)).toBe(false));
  it('rechaza basura', () => expect(verifySignature(body, 'sha256=zz', SECRET)).toBe(false));
});

describe('parseStatuses y describeError', () => {
  it('lee entregado y falló con el motivo en español', () => {
    const r = parseStatuses(payload([
      { id: 'wamid.A', status: 'delivered', timestamp: '1765000000' },
      { id: 'wamid.B', status: 'failed', timestamp: '1765000000', errors: [{ code: 131042, title: 'Business eligibility payment issue' }] },
      { id: 'wamid.C', status: 'deleted' },
    ]));
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ id: 'wamid.A', status: 'delivered', error: null, at: new Date(1765000000 * 1000).toISOString() });
    expect(r[1].error).toContain('medio de pago');
    expect(r[1].error).toContain('131042');
  });
  it('código desconocido: usa el texto de Meta', () => expect(describeError(999, 'Algo raro')).toBe('Algo raro (código 999)'));
  it('aviso sin estados (por ejemplo, un mensaje entrante)', () => expect(parseStatuses({ entry: [{ changes: [{ value: { messages: [{}] } }] }] })).toEqual([]));
});

describe('shouldUpdate (los avisos pueden llegar desordenados)', () => {
  it('avanza de enviado a entregado a leído', () => { expect(shouldUpdate('sent', 'delivered')).toBe(true); expect(shouldUpdate('delivered', 'read')).toBe(true); });
  it('no vuelve de leído a entregado', () => expect(shouldUpdate('read', 'delivered')).toBe(false));
  it('marca falló aunque figure enviado', () => expect(shouldUpdate('sent', 'failed')).toBe(true));
});

const db = vi.hoisted(() => ({ rows: [] as any[], updates: [] as any[] }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceClient: () => ({
    from: () => ({
      select: () => ({ in: async (_c: string, ids: string[]) => ({ data: db.rows.filter((r) => ids.includes(r.wa_message_id)) }) }),
      update: (patch: any) => ({ eq: async (_c: string, id: string) => { db.updates.push({ id, ...patch }); return { error: null }; } }),
    }),
  }),
}));

describe('ruta /api/whatsapp/webhook', async () => {
  process.env.WHATSAPP_APP_SECRET = SECRET;
  process.env.WHATSAPP_VERIFY_TOKEN = 'token-verificacion';
  const { GET, POST } = await import('@/app/api/whatsapp/webhook/route');
  const post = (body: string, sig?: string) => POST(new Request('https://www.legdays.app/api/whatsapp/webhook', { method: 'POST', body, headers: sig ? { 'x-hub-signature-256': sig } : {} }));

  beforeEach(() => { db.rows = [{ id: 'm1', status: 'sent', wa_message_id: 'wamid.A' }]; db.updates = []; });

  it('verificación de Meta: devuelve el challenge con el token correcto', async () => {
    const r = await GET(new Request('https://x/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=token-verificacion&hub.challenge=123'));
    expect(r.status).toBe(200); expect(await r.text()).toBe('123');
  });
  it('verificación de Meta: rechaza otro token', async () =>
    expect((await GET(new Request('https://x/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=1'))).status).toBe(403));
  it('rechaza avisos sin firma', async () => {
    expect((await post(JSON.stringify(payload([{ id: 'wamid.A', status: 'read' }])))).status).toBe(401);
    expect(db.updates).toHaveLength(0);
  });
  it('anota el estado entregado', async () => {
    const body = JSON.stringify(payload([{ id: 'wamid.A', status: 'delivered', timestamp: '1765000000' }]));
    const r = await post(body, sign(body));
    expect(r.status).toBe(200);
    expect(db.updates).toEqual([{ id: 'm1', status: 'delivered', status_at: new Date(1765000000 * 1000).toISOString() }]);
  });
  it('anota el error cuando falla', async () => {
    const body = JSON.stringify(payload([{ id: 'wamid.A', status: 'failed', timestamp: '1765000000', errors: [{ code: 131026 }] }]));
    await post(body, sign(body));
    expect(db.updates[0]).toMatchObject({ status: 'failed' });
    expect(db.updates[0].error).toContain('131026');
  });
});
