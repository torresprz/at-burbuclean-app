import { expect, it } from 'vitest';
import { tidyName } from './names';

it.each([
  ['berenice escalona', 'Berenice Escalona'],
  ['  Daniel   petit ', 'Daniel Petit'],
  ['María De La Luz fragoso', 'María de la Luz Fragoso'],
  ['ANGÉLICA MUÑOZ', 'Angélica Muñoz'],
  ['óscar', 'Óscar'],
  ['la güera', 'La Güera'],
  ['Rodolfo Jiménez Jr.', 'Rodolfo Jiménez Jr.'],
  ['Cliente Prueba E2E', 'Cliente Prueba E2E'],
  ['JC', 'JC'],
  ['ana y luis', 'Ana y Luis'],
  ['', ''],
])('tidyName(%s) → %s', (raw, expected) => {
  expect(tidyName(raw)).toBe(expected);
});
