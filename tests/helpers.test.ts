import { describe, expect, it } from 'vitest';
import { usernameToEmail } from '@/lib/auth';
import { normalizePhone, waLink } from '@/lib/phone';
import { TEXTS, reminderNotice, updateParams, waNotice } from '@/lib/textos';

describe('usernameToEmail', () => {
  it('convierte el usuario de la alumna en email interno', () =>
    expect(usernameToEmail('  Sofia ')).toBe(`sofia@${process.env.STUDENT_EMAIL_DOMAIN || 'alumnas.legday.com.ar'}`));
  it('deja pasar un email (la entrenadora entra con su email)', () =>
    expect(usernameToEmail('Admin@Example.com')).toBe('admin@example.com'));
});

describe('normalizePhone (formato que pide la API de WhatsApp)', () => {
  it('formato completo con 9', () => expect(normalizePhone('+54 9 11 5523-8841')).toBe('5491155238841'));
  it('agrega el 9 si falta', () => expect(normalizePhone('+54 11 5523-8841')).toBe('5491155238841'));
  it('quita el 0 de la característica y el 15', () => expect(normalizePhone('011 15 5523-8841')).toBe('5491155238841'));
  it('número local sin 0 ni 15', () => expect(normalizePhone('11 5523-8841')).toBe('5491155238841'));
  it('vacío', () => expect(normalizePhone('')).toBe(''));
});

describe('waLink (botón "Avisar por WhatsApp")', () => {
  it('arma el link wa.me con 549 y el texto codificado', () =>
    expect(waLink('011 15 5523-8841', 'Hola Ana! ¿Todo bien?')).toBe('https://wa.me/5491155238841?text=Hola%20Ana!%20%C2%BFTodo%20bien%3F'));
  it('sin teléfono no hay link', () => expect(waLink('', 'x')).toBeNull());
});

describe('textos de los avisos', () => {
  it('mismo texto para mail, botón y API de Meta', () => {
    const s = { id: '1', full_name: 'Ana Pérez', phone: '11 5523-8841' };
    const n = waNotice(s, 'actualizacion', updateParams(s, 'rutina'));
    expect(n.text).toBe(TEXTS.actualizacion(['Ana', 'Tu rutina', updateParams(s, 'rutina')[2]]));
    expect(n.text).toMatch(/^Hola Ana! Tu rutina en LegDay fue actualizada\. Entrá a .+ para verla\.$/);
  });
  const s = { id: '1', full_name: 'Ana Pérez', phone: '11 5523-8841', fee: 26000, next_due: '2026-12-15' };
  const none = new Set<string>();
  it('recordatorio: no aparece antes de 2 días hábiles', () => expect(reminderNotice(s, none, [], '2026-12-10')).toBeNull());
  it('recordatorio: aparece 2 días hábiles antes', () => {
    const n = reminderNotice(s, none, [], '2026-12-11')!;
    expect(n.type).toBe('recordatorio');
    expect(n.text).toContain('vence el mar 15 dic');
    expect(n.done).toBe(false);
  });
  it('vencida: cambia el texto', () => expect(reminderNotice(s, none, [], '2026-12-16')!.text).toContain('venció el'));
  it('marca "avisada" si ya se tocó el botón en el período', () =>
    expect(reminderNotice(s, none, [{ student_id: '1', type: 'recordatorio', created_at: '2026-12-11T15:00:00Z' }], '2026-12-12')!.done).toBe(true));
});
