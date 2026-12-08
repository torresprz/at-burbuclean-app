import { describe, expect, it, vi } from 'vitest';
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

describe('readyWhatsAppUrl', () => {
  it('usa la regla común de teléfonos y agrega 52 a los de México', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://app.test', pathname: '/' } });
    const { readyWhatsAppUrl } = await import('./whatsapp');
    const o = { folio: 7, code: 'abc', customer_name: 'Ana López' };
    expect(readyWhatsAppUrl({ ...o, customer_phone: '+52 1 55 1234 5678' })).toMatch(/^https:\/\/wa\.me\/525512345678\?text=Hola%20Ana%2C/);
    expect(readyWhatsAppUrl({ ...o, customer_phone: '12345' })).toBeNull();
    vi.unstubAllGlobals();
  });
});
