import { expect, test } from 'vitest';
import { crearCsv } from './csv';

test('CSV para Excel y Numbers en español', () => {
  const instante = new Date(2026, 2, 5, 9, 7).toISOString();
  expect(crearCsv([{ instante, repeticiones: 12 }])).toBe('\uFEFFfecha;repeticiones\r\n2026-03-05 09:07;12\r\n');
});
