/**
 * Seguridad de la carga de pesos: la alumna solo puede cargar y borrar lo suyo,
 * aunque mande otro student_id en el formulario; sin sesión no se toca la base.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ profile: null as any, serviceCalls: 0, inserted: [] as any[], deleted: [] as string[], row: null as any }));

vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error('REDIRECT:' + url); } }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/supabase/server', () => ({
  getCurrentProfile: async () => state.profile,
  createServiceClient: () => {
    state.serviceCalls++;
    const q: any = {
      select: () => q, eq: () => q,
      maybeSingle: async () => ({ data: state.row }),
      insert: async (v: any) => { state.inserted.push(v); return { error: null }; },
      delete: () => ({ eq: async (_c: string, id: string) => { state.deleted.push(id); return { error: null }; } }),
    };
    return { from: () => q };
  },
}));

const { logWeight, deleteWeight } = await import('@/app/pesos-actions');
const form = (o: Record<string, string>) => { const f = new FormData(); Object.entries(o).forEach(([k, v]) => f.set(k, v)); return f; };

beforeEach(() => { state.serviceCalls = 0; state.inserted = []; state.deleted = []; state.row = null; });

describe('carga de pesos', () => {
  it('sin sesión manda al login sin tocar la base', async () => {
    state.profile = null;
    await expect(logWeight(form({ exercise: 'Hip thrust', weight: '40' }))).rejects.toThrow('REDIRECT:/login');
    expect(state.serviceCalls).toBe(0);
  });

  it('la alumna pausada no puede cargar', async () => {
    state.profile = { id: 'a1', role: 'alumna', active: false };
    await expect(logWeight(form({ exercise: 'Hip thrust', weight: '40' }))).rejects.toThrow('REDIRECT:/salir');
    expect(state.serviceCalls).toBe(0);
  });

  it('la alumna siempre carga a su nombre, aunque mande otro student_id', async () => {
    state.profile = { id: 'a1', role: 'alumna', active: true };
    await expect(logWeight(form({ student_id: 'otra', exercise: 'Hip thrust', weight: '42,5', reps: '10' }))).rejects.toThrow(/REDIRECT:\/mi-panel\?ver=progreso&ej=hip\+thrust.*ok=/);
    expect(state.inserted).toHaveLength(1);
    expect(state.inserted[0]).toMatchObject({ student_id: 'a1', exercise: 'Hip thrust', weight: 42.5, reps: 10, created_by: 'a1' });
  });

  it('rechaza peso inválido y fecha futura', async () => {
    state.profile = { id: 'a1', role: 'alumna', active: true };
    await expect(logWeight(form({ exercise: 'Hip thrust', weight: 'mucho' }))).rejects.toThrow(/error=/);
    await expect(logWeight(form({ exercise: 'Hip thrust', weight: '40', logged_on: '2999-01-01' }))).rejects.toThrow(/error=/);
    expect(state.inserted).toHaveLength(0);
  });

  it('la entrenadora no puede cargar a alguien que no es alumna', async () => {
    state.profile = { id: 'adm', role: 'admin', active: true };
    state.row = { role: 'admin' };
    await expect(logWeight(form({ student_id: 'adm', exercise: 'Hip thrust', weight: '40' }))).rejects.toThrow(/REDIRECT:\/admin\/progreso\?error=/);
    expect(state.inserted).toHaveLength(0);
  });

  it('la entrenadora carga para una alumna', async () => {
    state.profile = { id: 'adm', role: 'admin', active: true };
    state.row = { role: 'alumna' };
    await expect(logWeight(form({ student_id: 'a1', exercise: 'Hip thrust', weight: '40' }))).rejects.toThrow(/REDIRECT:\/admin\/progreso\?alumna=a1.*ok=/);
    expect(state.inserted[0]).toMatchObject({ student_id: 'a1', created_by: 'adm' });
  });
});

describe('borrar un peso', () => {
  it('la alumna no puede borrar el registro de otra', async () => {
    state.profile = { id: 'a1', role: 'alumna', active: true };
    state.row = { student_id: 'a2', exercise: 'Hip thrust' };
    await expect(deleteWeight(form({ id: 'r1', student_id: 'a2' }))).rejects.toThrow(/error=/);
    expect(state.deleted).toHaveLength(0);
  });
  it('la alumna borra lo suyo', async () => {
    state.profile = { id: 'a1', role: 'alumna', active: true };
    state.row = { student_id: 'a1', exercise: 'Hip thrust' };
    await expect(deleteWeight(form({ id: 'r1' }))).rejects.toThrow(/ok=/);
    expect(state.deleted).toEqual(['r1']);
  });
});
