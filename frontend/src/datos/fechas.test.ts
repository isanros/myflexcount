import { expect, test } from 'vitest';
import { diaLocal, diaSemana, nombreDia, rangoDias, sumarDias } from './fechas';

test('el día es el local', () => {
  expect(diaLocal(new Date(2026, 6, 2, 0, 30))).toBe('2026-07-02');
});

test('los cambios de hora no saltan ni repiten días', () => {
  expect(rangoDias('2026-03-28', '2026-03-30')).toEqual(['2026-03-28', '2026-03-29', '2026-03-30']);
  expect(rangoDias('2026-10-24', '2026-10-26')).toEqual(['2026-10-24', '2026-10-25', '2026-10-26']);
  expect(sumarDias('2028-03-01', -1)).toBe('2028-02-29');
});

test('la semana empieza en lunes', () => {
  expect(diaSemana('2026-12-28')).toBe(0);
  expect(diaSemana('2027-01-03')).toBe(6);
});

test('nombres de los días', () => {
  expect(nombreDia('2026-12-29', '2026-12-29')).toBe('Hoy');
  expect(nombreDia('2026-12-28', '2026-12-29')).toBe('Ayer');
  expect(nombreDia('2026-12-21', '2026-12-29')).toBe('Lunes, 21 de diciembre');
  expect(nombreDia('2025-12-29', '2026-12-29')).toMatch(/2025/);
});
