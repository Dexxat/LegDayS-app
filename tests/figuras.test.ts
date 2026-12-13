import { describe, expect, it } from 'vitest';
import { FIGURAS, FIGURA_KEYS, SIN_FIGURA, figuraSvg, guessFigura, resolveFigura } from '@/lib/figuras';

describe('figuras animadas', () => {
  it('elige la figura correcta para los ejercicios de ejemplo', () => {
    const esperado: Record<string, string> = {
      'Hip thrust con barra': 'hip-thrust',
      'Peso muerto rumano': 'peso-muerto-rumano',
      'Sentadilla búlgara': 'sentadilla-bulgara',
      'Abducción en máquina': 'abduccion-maquina',
      'Sentadilla libre': 'sentadilla',
      'Prensa 45°': 'prensa-45',
      'Sillón de cuádriceps': 'sillon-cuadriceps',
      'Estocadas caminando': 'estocada',
      'Jalón al pecho': 'jalon-pecho',
      'Remo con mancuerna': 'remo',
      'Press militar con mancuernas': 'press-hombros',
      'Plancha frontal': 'plancha',
      'Curl femoral acostada': 'curl-femoral',
      'Curl de bíceps': 'curl-biceps',
      'Peso muerto convencional': 'peso-muerto',
      'Sentadilla goblet': 'sentadilla-goblet',
    };
    for (const [name, key] of Object.entries(esperado)) expect(guessFigura(name), name).toBe(key);
    expect(guessFigura('Ejercicio inventado')).toBeNull();
  });

  it('respeta la elección de la entrenadora', () => {
    expect(resolveFigura('plancha', 'Sentadilla libre')).toBe('plancha');
    expect(resolveFigura(SIN_FIGURA, 'Sentadilla libre')).toBeNull();
    expect(resolveFigura(null, 'Sentadilla libre')).toBe('sentadilla');
    expect(resolveFigura('no-existe', 'Sentadilla libre')).toBe('sentadilla');
  });

  it('todas las figuras se dibujan, quietas y animadas, con números válidos', () => {
    for (const k of FIGURA_KEYS) {
      const F = FIGURAS[k];
      expect(F.frames.length, k).toBeGreaterThanOrEqual(2);
      const joints = Object.keys(F.frames[0]).sort().join();
      F.frames.forEach((f) => expect(Object.keys(f).sort().join(), k).toBe(joints));
      for (const animated of [false, true]) {
        const svg = figuraSvg(k, { animated })!;
        expect(svg, k).toMatch(/^<svg /);
        expect(svg, k).not.toMatch(/NaN|undefined/);
        expect(svg.includes('<animate'), k).toBe(animated);
      }
    }
  });

  it('escapa el nombre del ejercicio', () => {
    expect(figuraSvg('plancha', { title: '<b>"x"</b>' })).toContain('Figura: &lt;b>&quot;x&quot;&lt;/b>');
  });
});
