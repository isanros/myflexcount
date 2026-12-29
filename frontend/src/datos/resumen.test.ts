import { expect, test } from 'vitest';
import { sumarAlResumen } from './resumen';

const resumen = { hoy: 40, objetivo: 50, racha: 2, semana: 100, mes: 300, total: 900 };

test('suma cada serie donde toca', () => {
  // El 1 de julio de 2026 es miércoles: la semana empezó en junio.
  const series = [
    { dia: '2026-07-01', repeticiones: 5 },
    { dia: '2026-06-30', repeticiones: 7 },
    { dia: '2026-06-01', repeticiones: 11 },
  ];
  expect(sumarAlResumen(resumen, series, '2026-07-01')).toEqual({
    hoy: 45, objetivo: 50, racha: 2, semana: 112, mes: 305, total: 923,
  });
});

test('completar el objetivo alarga la racha una sola vez', () => {
  const serie = { dia: '2026-07-01', repeticiones: 10 };
  const cumplido = sumarAlResumen(resumen, [serie], '2026-07-01');
  expect(cumplido.racha).toBe(3);
  expect(sumarAlResumen(cumplido, [serie], '2026-07-01').racha).toBe(3);
});
