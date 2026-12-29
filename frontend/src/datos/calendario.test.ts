import { expect, test } from 'vitest';
import { nivel, SEMANAS, semanasDelAnio, sumarPendientes } from './calendario';

test('niveles según el objetivo del día', () => {
  expect(nivel(undefined)).toBe(0);
  expect(nivel({ repeticiones: 24, objetivo: 50 })).toBe(1);
  expect(nivel({ repeticiones: 25, objetivo: 50 })).toBe(2);
  expect(nivel({ repeticiones: 50, objetivo: 50 })).toBe(3);
});

test.each(['2026-12-28', '2026-12-29', '2027-01-03'])('el calendario acaba en %s', (hoy) => {
  const semanas = semanasDelAnio(hoy);
  expect(semanas).toHaveLength(SEMANAS);
  expect(semanas.slice(0, -1).every((s) => s.length === 7)).toBe(true);
  expect(semanas.at(-1)!.at(-1)).toBe(hoy);
});

test('las series pendientes se suman al día', () => {
  const dia = { dia: '2026-12-29', repeticiones: 10, series: 1, objetivo: 50 };
  const mapa = sumarPendientes(
    [dia],
    [
      { dia: '2026-12-29', repeticiones: 5 },
      { dia: '2026-12-28', repeticiones: 7 },
    ],
    60,
  );
  expect(mapa.get('2026-12-29')).toEqual({ ...dia, repeticiones: 15, series: 2 });
  expect(mapa.get('2026-12-28')).toEqual({ dia: '2026-12-28', repeticiones: 7, series: 1, objetivo: 60 });
  expect(dia.repeticiones).toBe(10);
});
