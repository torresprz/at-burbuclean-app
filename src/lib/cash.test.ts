import { expect, it } from 'vitest';
import { isClosingTime } from './cash';

it.each([
  ['2026-12-23T18:14:00', false], ['2026-12-23T18:15:00', true], // miércoles
  ['2026-12-26T13:44:00', false], ['2026-12-26T13:45:00', true], // sábado
])('%s → hora de corte: %s', (now, expected) => {
  expect(isClosingTime(new Date(now))).toBe(expected);
});
