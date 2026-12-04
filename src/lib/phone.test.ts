import { describe, expect, it } from 'vitest';
import { formatPhone, isValidPhone, normalizePhone } from './phone';

describe('normalizePhone', () => {
  it.each([
    ['+52 1 55 1234 5678', '5512345678'],
    ['+52 55 1234 5678', '5512345678'],
    ['55-1234-5678', '5512345678'],
    ['+1 (212) 555-0100', '12125550100'],
    ['', ''],
  ])('%s → %s', (raw, expected) => expect(normalizePhone(raw)).toBe(expected));

  it('no recorta números nacionales de 10 dígitos que empiezan con 52', () => {
    expect(normalizePhone('5212345678')).toBe('5212345678');
  });
});

describe('formatPhone / isValidPhone', () => {
  it('formatea MX y antepone + a internacionales', () => {
    expect(formatPhone('5215512345678')).toBe('55 1234 5678');
    expect(formatPhone('12125550100')).toBe('+12125550100');
  });
  it('valida longitud', () => {
    expect(isValidPhone('5512345678')).toBe(true);
    expect(isValidPhone('551234')).toBe(false);
  });
});
