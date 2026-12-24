import { expect, it } from 'vitest';
import { greeting } from './format';
import { isChristmas, receiptThanks } from './season';

it.each([
  [new Date(2026, 10, 30, 23, 59), false],
  [new Date(2026, 11, 1), true],
  [new Date(2026, 11, 31), true],
  [new Date(2027, 0, 6, 23, 59), true],
  [new Date(2027, 0, 7), false],
  [new Date(2027, 6, 15), false],
])('isChristmas(%s) → %s', (date, expected) => {
  expect(isChristmas(date)).toBe(expected);
});

it.each([
  [new Date(2026, 11, 23), 'Buenos días', '¡Felices fiestas! Gracias por tu preferencia.'],
  [new Date(2026, 11, 24), 'Feliz Navidad', '¡Feliz Navidad! Gracias por tu preferencia.'],
  [new Date(2026, 11, 25, 23, 59), 'Feliz Navidad', '¡Feliz Navidad! Gracias por tu preferencia.'],
  [new Date(2026, 11, 26), 'Buenos días', '¡Felices fiestas! Gracias por tu preferencia.'],
  [new Date(2027, 0, 7), 'Buenos días', 'Gracias por tu preferencia.'],
])('saludo y nota el %s', (date, hello, thanks) => {
  expect(greeting(date)).toBe(hello);
  expect(receiptThanks(date)).toBe(thanks);
});
