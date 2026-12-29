// Textos que se muestran durante el entrenamiento.
import { MOTIVO } from './counter.js';
import type { Resultado } from './tipos';

const NOMBRES: Record<string, string> = {
  hombro: 'hombro',
  codo: 'codo',
  muneca: 'muñeca',
  cadera: 'cadera',
};

export function textoAviso({ motivo, perdidos }: Pick<Resultado, 'motivo' | 'perdidos'>) {
  switch (motivo) {
    case MOTIVO.SIN_PERSONA:
      return 'No te veo. Colócate dentro de la imagen';
    case MOTIVO.PUNTOS_PERDIDOS: {
      const lista = new Intl.ListFormat('es').format(perdidos.map((p) => NOMBRES[p]));
      return `No veo bien: ${lista}`;
    }
    case MOTIVO.NO_HORIZONTAL:
      return 'Ponte en plancha';
    case MOTIVO.CUERPO_DOBLADO:
      return 'Pon el cuerpo recto';
    default:
      return null;
  }
}

export function textoErrorCamara(error: unknown) {
  const nombre = error instanceof Error ? error.name : undefined;
  switch (nombre) {
    case 'NotAllowedError':
    case 'SecurityError':
      return (
        'No hay permiso para usar la cámara.\n' +
        'En Safari, abre el menú de la página en la barra de direcciones, entra en los ajustes del sitio web y permite la cámara. ' +
        'Si usas la app desde la pantalla de inicio, ciérrala del todo, ábrela otra vez y acepta el permiso.'
      );
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No se ha encontrado ninguna cámara en este dispositivo.';
    case 'NotReadableError':
    case 'AbortError':
      return 'La cámara está ocupada o no responde. Cierra otras apps que la usen y pulsa Empezar otra vez.';
    case 'SinSoporte':
      return 'Este navegador no da acceso a la cámara. Abre la página con https:// en Safari.';
    default:
      return `No se ha podido abrir la cámara (${nombre ?? 'error desconocido'}). Pulsa Empezar para reintentarlo.`;
  }
}

export const ERROR_MODELO =
  'No se ha podido cargar el modelo que detecta la postura.\n' +
  'Comprueba la conexión y recarga la página. Solo hace falta internet la primera vez.';
