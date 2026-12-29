import type { Serie } from '@/api/cliente';
import { diaLocal, horaLocal } from './fechas';

export function crearCsv(series: Pick<Serie, 'instante' | 'repeticiones'>[]) {
  const filas = series.map(({ instante, repeticiones }) => {
    const fecha = new Date(instante);
    return `${diaLocal(fecha)} ${horaLocal(fecha)};${repeticiones}`;
  });
  // Punto y coma y BOM: así Excel y Numbers en español lo abren en columnas.
  return `\uFEFF${['fecha;repeticiones', ...filas].join('\r\n')}\r\n`;
}

export async function entregarCsv(texto: string) {
  const archivo = new File([texto], 'flexiones.csv', { type: 'text/csv' });
  // En iOS, el menú de compartir es la vía fiable para guardar un archivo desde una app instalada.
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] });
      return;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
    }
  }
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = archivo.name;
  document.body.append(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 60_000);
}
