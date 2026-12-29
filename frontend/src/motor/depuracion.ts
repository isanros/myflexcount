import { VISTA } from './counter.js';
import type { Resultado } from './tipos';

export const ETIQUETAS: Record<string, string> = {
  codoAbajo: 'Lado: codo abajo (°)',
  codoArriba: 'Lado: codo arriba (°)',
  ladoSubidaMin: 'Lado: subida mín.',
  inclinacionMax: 'Lado: inclinación máx. (°)',
  cuerpoRectoMin: 'Lado: cuerpo recto mín. (°)',
  frenteAbajo: 'Frente: altura abajo',
  frenteArriba: 'Frente: altura arriba',
  frenteSubidaMin: 'Frente: subida mín.',
  separacionFrente: 'Separación para frente',
  visibilidadMin: 'Visibilidad mín. (0-1)',
  visibilidadManoFrente: 'Visibilidad mano de frente',
  visibilidadTobillo: 'Visibilidad para usar tobillo',
  ventajaCambioLado: 'Ventaja cambio de lado',
  margenSuperior: 'Margen superior (0-1)',
  suavizadoMs: 'Suavizado (ms)',
  graciaMs: 'Gracia (ms)',
  memoriaMs: 'Memoria sin ver (ms)',
};

export function textoDepuracion(r: Resultado, fps: number) {
  const numero = (n: number | null) => (n === null ? '–' : n.toFixed(2));
  const grados = (n: number | null) => (n === null ? '–' : `${n.toFixed(0)}°`);
  const medidas =
    r.vista === VISTA.FRENTE
      ? [`altura      ${numero(r.medida)} (bruta ${numero(r.alturaBruta)})`]
      : [
          `codo        ${grados(r.medida)} (bruto ${grados(r.codoBruto)})`,
          `inclinación ${grados(r.inclinacion)}`,
          `cuerpo      ${r.cuerpo === null ? 'sin tobillo' : grados(r.cuerpo)}`,
          `lado        ${r.lado ?? '–'}`,
        ];
  return [
    `estado      ${r.estado}`,
    `vista       ${r.vista ?? '–'} (separación ${numero(r.separacion)})`,
    ...medidas,
    `visibilidad ${numero(r.visibilidad)}`,
    `problema    ${r.motivo ?? 'ninguno'}`,
    `FPS         ${fps}`,
  ].join('\n');
}
