import { LADOS, VISTA } from './counter.js';
import { conexionesCuerpo } from './detector';
import type { Puntos, Resultado } from './tipos';

const COLOR_BIEN = '#34d399';
const COLOR_AVISO = '#fbbf24';

export function dibujarEsqueleto(
  lienzo: HTMLCanvasElement,
  puntos: Puntos,
  r: Resultado,
  ancho: number,
  alto: number,
  visibilidadMin: number,
) {
  const dibujo = lienzo.getContext('2d');
  if (!dibujo) return;
  if (lienzo.width !== ancho || lienzo.height !== alto) {
    lienzo.width = ancho;
    lienzo.height = alto;
  }
  dibujo.clearRect(0, 0, ancho, alto);
  if (!puntos) return;

  const grosor = Math.max(ancho, alto) / 160;
  const visible = (i: number) => puntos[i].visibility >= visibilidadMin;
  const linea = (a: number, b: number) => {
    if (!visible(a) || !visible(b)) return;
    dibujo.beginPath();
    dibujo.moveTo(puntos[a].x * ancho, puntos[a].y * alto);
    dibujo.lineTo(puntos[b].x * ancho, puntos[b].y * alto);
    dibujo.stroke();
  };

  dibujo.lineCap = 'round';
  dibujo.lineWidth = grosor * 0.6;
  dibujo.strokeStyle = 'rgb(255 255 255 / 0.55)';
  for (const { start, end } of conexionesCuerpo()) {
    if (start > 10 && end > 10) linea(start, end); // sin los puntos de la cara
  }

  // Resalta los puntos que se usan: un lado del cuerpo, o los dos brazos si está de frente.
  const color = r.motivo ? COLOR_AVISO : COLOR_BIEN;
  dibujo.lineWidth = grosor * 1.4;
  dibujo.strokeStyle = color;
  dibujo.fillStyle = color;
  const cadena = (indices: number[]) => {
    indices.slice(1).forEach((indice, i) => linea(indices[i], indice));
    for (const i of indices.filter(visible)) {
      dibujo.beginPath();
      dibujo.arc(puntos[i].x * ancho, puntos[i].y * alto, grosor * 1.6, 0, Math.PI * 2);
      dibujo.fill();
    }
  };
  if (r.vista === VISTA.FRENTE) {
    const { izquierdo, derecho } = LADOS;
    cadena([izquierdo.muneca, izquierdo.codo, izquierdo.hombro, derecho.hombro, derecho.codo, derecho.muneca]);
  } else if (r.lado) {
    const { hombro, codo, muneca, cadera, tobillo } = LADOS[r.lado];
    cadena([muneca, codo, hombro, cadera]);
    if (r.cuerpo !== null) cadena([cadera, tobillo]); // solo si se ha tenido en cuenta
  }
}
