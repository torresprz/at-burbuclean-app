import { describe, expect, it } from 'vitest';
import { foldText, searchCustomers } from './search';

const list = [
  { name: 'María José López', phone: '5511112222' },
  { name: 'José Pérez', phone: '5533334444' },
  { name: 'Ana Josefina', phone: '5599990000' },
  { name: 'Lavandería Centro', phone: '12125550100' },
];

describe('searchCustomers', () => {
  it('ignora acentos y mayúsculas', () => {
    expect(foldText('JOSÉ')).toBe('jose');
    expect(searchCustomers(list, 'jose').map((c) => c.name)).toEqual(['José Pérez', 'María José López', 'Ana Josefina']);
  });

  it('acepta palabras en cualquier orden', () => {
    expect(searchCustomers(list, 'lopez maria').map((c) => c.name)).toEqual(['María José López']);
  });

  it('busca por teléfono con o sin espacios', () => {
    expect(searchCustomers(list, '55 3333').map((c) => c.name)).toEqual(['José Pérez']);
    expect(searchCustomers(list, '0000').map((c) => c.name)).toEqual(['Ana Josefina']);
  });

  it('sin búsqueda devuelve los primeros (recientes) respetando el límite', () => {
    expect(searchCustomers(list, '', 2)).toHaveLength(2);
  });
});
