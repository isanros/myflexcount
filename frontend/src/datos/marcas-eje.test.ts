import { expect, test } from 'vitest';
import { marcasEje } from './marcas-eje';

test.each([
  [1, [0, 1]],
  [7, [0, 2, 4, 6, 8]],
  [79, [0, 20, 40, 60, 80]],
  [100, [0, 20, 40, 60, 80, 100]],
  [430, [0, 100, 200, 300, 400, 500]],
])('hasta %i', (maximo, marcas) => {
  expect(marcasEje(maximo)).toEqual(marcas);
});
