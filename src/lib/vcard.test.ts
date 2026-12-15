import { describe, expect, it } from 'vitest';
import { parseVCards, toVCards } from './vcard';

const card = (...lines: string[]) => ['BEGIN:VCARD', 'VERSION:3.0', ...lines, 'END:VCARD'].join('\r\n');

describe('parseVCards', () => {
  it('lee la exportación de WhatsApp (waid) y normaliza a 10 dígitos', () => {
    const r = parseVCards(card('N:;Susana;;;', 'FN:Susana', 'TEL;waid=5215512345678:+52 1 55 1234 5678'));
    expect(r.contacts).toEqual([{ name: 'Susana', phone: '5512345678' }]);
  });

  it('acepta los formatos +52, nacional y lada internacional', () => {
    const r = parseVCards([
      card('FN:Ana', 'TEL;type=CELL;type=VOICE:+52 55 1111 2222'),
      card('FN:Beto', 'TEL:55 3333 4444'),
      card('FN:Carla', 'TEL:+1 (212) 555-0100'),
    ].join('\r\n'));
    expect(r.contacts.map((c) => c.phone)).toEqual(['5511112222', '5533334444', '12125550100']);
  });

  it('usa N cuando falta FN y respeta el orden Nombre Apellido', () => {
    const r = parseVCards(card('N:Gómez;Laura;;Sra.;', 'TEL:5512345678'));
    expect(r.contacts[0]?.name).toBe('Sra. Laura Gómez');
  });

  it('decodifica quoted-printable UTF-8 con continuación de línea', () => {
    const r = parseVCards(card('FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:Jos=C3=A9 Mar=', '=C3=ADa', 'TEL:5512345678'));
    expect(r.contacts[0]?.name).toBe('José María');
  });

  it('desdobla líneas largas (RFC 6350) y quita escapes', () => {
    const r = parseVCards(card('FN:Lavandería\\, Sucursal', ' Centro', 'TEL:5512345678'));
    expect(r.contacts[0]?.name).toBe('Lavandería, SucursalCentro');
  });

  it('prefiere el celular cuando hay varios teléfonos', () => {
    const r = parseVCards(card('FN:Dora', 'TEL;TYPE=HOME:5500000000', 'TEL;TYPE=CELL:5599999999'));
    expect(r.contacts[0]?.phone).toBe('5599999999');
  });

  it('omite tarjetas sin nombre o sin teléfono y cuenta duplicados', () => {
    const r = parseVCards([
      card('FN:Sin Tel'),
      card('TEL:5512345678'),
      card('FN:Uno', 'TEL:5512345678'),
      card('FN:Uno Repetido', 'TEL:+52 1 55 1234 5678'),
    ].join('\n'));
    expect(r).toEqual({ contacts: [{ name: 'Uno', phone: '5512345678' }], skipped: 2, duplicates: 1 });
  });

  it('ignora BOM y saltos de línea Unix', () => {
    const r = parseVCards(String.fromCharCode(0xfeff) + card('FN:Eva', 'TEL:5512345678').replace(/\r\n/g, '\n'));
    expect(r.contacts).toHaveLength(1);
  });
});

describe('toVCards', () => {
  it('exporta con lada y se vuelve a leer igual', () => {
    const contacts = [{ name: 'Lavandería, Centro; Sra. José', phone: '5512345678' }, { name: 'Eva', phone: '12125551234' }];
    const vcf = toVCards(contacts);
    expect(vcf).toContain('TEL;TYPE=CELL:+525512345678');
    expect(vcf).toContain('TEL;TYPE=CELL:+12125551234');
    expect(parseVCards(vcf).contacts).toEqual([contacts[1], contacts[0]]); // el lector ordena por nombre
  });
});
