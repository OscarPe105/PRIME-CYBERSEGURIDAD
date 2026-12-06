import { describe, expect, it } from 'vitest';
import { EVIDENCE_MAX_BYTES, evidenceProblem } from '../src/app/components/finding-detail.component';

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name);

describe('Validación de evidencias antes de subir', () => {
  it('acepta TXT, JSON, PNG y PDF sin importar mayúsculas', () => {
    for (const name of ['nota.txt', 'salida.JSON', 'captura.png', 'informe.Pdf']) {
      expect(evidenceProblem(file(name))).toBe('');
    }
  });

  it('rechaza otros tipos, archivos sin extensión, vacíos o de más de 2 MB', () => {
    expect(evidenceProblem(file('script.exe'))).toContain('Solo se aceptan');
    expect(evidenceProblem(file('foto.jpg'))).toContain('Solo se aceptan');
    expect(evidenceProblem(file('captura.png.exe'))).toContain('Solo se aceptan');
    expect(evidenceProblem(file('README'))).toContain('Solo se aceptan');
    expect(evidenceProblem(file('vacio.txt', 0))).toContain('vacío');
    expect(evidenceProblem(file('grande.pdf', EVIDENCE_MAX_BYTES + 1))).toContain('2 MB');
  });
});
