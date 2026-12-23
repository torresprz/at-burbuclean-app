import { expect, it } from 'vitest';
import { isChristmas } from './season';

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
