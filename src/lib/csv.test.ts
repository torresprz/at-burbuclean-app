import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';

describe('toCsv', () => {
  it('escapa comas, comillas y saltos de línea, con BOM y CRLF', () => {
    const csv = toCsv([{ a: 'Pérez, Ana', b: 'dijo "hola"', c: 10.5 }, { a: null, b: 'línea\nnueva', c: 0 }], [
      ['Nombre', (r) => r.a], ['Nota', (r) => r.b], ['Monto', (r) => r.c],
    ]);
    expect(csv).toBe('\uFEFFNombre,Nota,Monto\r\n"Pérez, Ana","dijo ""hola""",10.5\r\n,"línea\nnueva",0');
  });
});
