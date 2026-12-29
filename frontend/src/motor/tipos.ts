import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export type Puntos = NormalizedLandmark[] | null;
export type Modo = 'camara' | 'video';
export type Camara = 'user' | 'environment';

/** Lo que devuelve ContadorFlexiones.procesar() en cada fotograma. */
export interface Resultado {
  repeticiones: number;
  estado: string;
  vista: string | null;
  medida: number | null;
  nuevaRepeticion: boolean;
  motivo: string | null;
  avisar: boolean;
  muyArriba: boolean;
  lado: 'izquierdo' | 'derecho' | null;
  visibilidad: number;
  perdidos: string[];
  separacion: number | null;
  codoBruto: number | null;
  inclinacion: number | null;
  cuerpo: number | null;
  alturaBruta: number | null;
}
