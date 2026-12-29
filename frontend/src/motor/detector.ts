// Carga del modelo de MediaPipe. Hay un solo detector para toda la app: tarda en arrancar.
import type { PoseLandmarker } from '@mediapipe/tasks-vision';

type Conexiones = typeof PoseLandmarker.POSE_CONNECTIONS;

// Las rutas llevan la versión: así el navegador solo los descarga de nuevo si cambian.
const WASM = new URL('/mediapipe-1.5.0', location.origin).href;
const MODELO = new URL('/modelos/pose_landmarker_lite_float16_v1.task', location.origin).href;

let actual: PoseLandmarker | null = null;
let carga: Promise<PoseLandmarker> | null = null;
let conexiones: Conexiones = [];
let ultimaMarca = 0;
let alPerderContexto: (() => void) | null = null;

export const detectorActual = () => actual;
export const conexionesCuerpo = () => conexiones;

/** Quién se entera de que iOS ha retirado el contexto gráfico. */
export function vigilarContexto(aviso: (() => void) | null) {
  alPerderContexto = aviso;
}

// MediaPipe exige marcas de tiempo siempre crecientes.
export function marcaDeTiempo() {
  ultimaMarca = Math.max(performance.now(), ultimaMarca + 1);
  return ultimaMarca;
}

async function crearDetector() {
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
  conexiones = PoseLandmarker.POSE_CONNECTIONS;
  // Con la ruta explícita, los WASM salen del proyecto. Sin ella, la librería usa su CDN.
  const archivos = await FilesetResolver.forVisionTasks(WASM);

  const crear = async (delegate: 'GPU' | 'CPU') => {
    const canvas = document.createElement('canvas');
    const nuevo = await PoseLandmarker.createFromOptions(archivos, {
      baseOptions: { modelAssetPath: MODELO, delegate },
      canvas,
      runningMode: 'VIDEO',
      numPoses: 1,
      // Con el 0,5 de fábrica puede seguir varios segundos una postura equivocada.
      minPosePresenceConfidence: 0.7,
      minTrackingConfidence: 0.7,
    });
    // iOS puede retirar el contexto gráfico al pasar la app a segundo plano.
    canvas.addEventListener('webglcontextlost', () => {
      if (actual !== nuevo) return;
      if (alPerderContexto) alPerderContexto();
      else descartarDetector(); // se volverá a cargar al empezar
    });
    // La primera detección es lenta: se hace aquí, con una imagen vacía.
    const vacia = document.createElement('canvas');
    vacia.width = vacia.height = 256;
    vacia.getContext('2d')?.fillRect(0, 0, 256, 256);
    nuevo.detectForVideo(vacia, marcaDeTiempo());
    return nuevo;
  };

  try {
    return await crear('GPU');
  } catch (error) {
    console.warn('La GPU no está disponible; se usa la CPU:', error);
    return crear('CPU');
  }
}

export function cargarDetector() {
  carga ??= crearDetector().then(
    (nuevo) => (actual = nuevo),
    (error) => {
      carga = null; // permite reintentar
      throw error;
    },
  );
  return carga;
}

export function descartarDetector() {
  const anterior = actual;
  actual = null;
  carga = null;
  try {
    anterior?.close();
  } catch {
    // El detector ya estaba roto.
  }
}
