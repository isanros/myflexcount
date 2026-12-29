import type { Dia } from '@/api/cliente';
import { diaSemana, rangoDias, sumarDias } from './fechas';

/** 0: nada, 1: menos de la mitad del objetivo, 2: la mitad o más, 3: cumplido. */
export type Nivel = 0 | 1 | 2 | 3;

export function nivel(dia: Pick<Dia, 'repeticiones' | 'objetivo'> | undefined): Nivel {
  if (!dia || dia.repeticiones < 1) return 0;
  const parte = dia.repeticiones / dia.objetivo;
  return parte >= 1 ? 3 : parte >= 0.5 ? 2 : 1;
}

export const SEMANAS = 53;

/** Primer día del calendario: el lunes de hace 52 semanas. */
export const inicioCalendario = (hoy: string) => sumarDias(hoy, -diaSemana(hoy) - (SEMANAS - 1) * 7);

/** Columnas de lunes a domingo, hasta hoy. */
export function semanasDelAnio(hoy: string) {
  const dias = rangoDias(inicioCalendario(hoy), hoy);
  return Array.from({ length: SEMANAS }, (_, i) => dias.slice(i * 7, i * 7 + 7));
}

/** Suma a los días del servidor las series que aún no han salido del móvil. */
export function sumarPendientes(
  dias: Dia[],
  pendientes: { dia: string; repeticiones: number }[],
  objetivo: number,
): Map<string, Dia> {
  const mapa = new Map(dias.map((d) => [d.dia, d]));
  for (const { dia, repeticiones } of pendientes) {
    const previo = mapa.get(dia) ?? { dia, repeticiones: 0, series: 0, objetivo };
    mapa.set(dia, { ...previo, repeticiones: previo.repeticiones + repeticiones, series: previo.series + 1 });
  }
  return mapa;
}
