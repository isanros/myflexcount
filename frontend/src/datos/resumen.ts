import type { Resumen } from '@/api/cliente';
import { diaSemana, sumarDias } from './fechas';

/** Suma series que el resumen del servidor aún no incluye. La racha solo cambia si completan el día de hoy. */
export function sumarAlResumen(
  resumen: Resumen,
  series: { dia: string; repeticiones: number }[],
  hoy: string,
): Resumen {
  const suma = (desde: string) =>
    series.filter((s) => s.dia >= desde && s.dia <= hoy).reduce((total, s) => total + s.repeticiones, 0);
  const deHoy = resumen.hoy + suma(hoy);
  const recienCumplido = resumen.hoy < resumen.objetivo && deHoy >= resumen.objetivo;
  return {
    ...resumen,
    hoy: deHoy,
    semana: resumen.semana + suma(sumarDias(hoy, -diaSemana(hoy))),
    mes: resumen.mes + suma(`${hoy.slice(0, 7)}-01`),
    total: resumen.total + suma(''),
    racha: resumen.racha + (recienCumplido ? 1 : 0),
  };
}
