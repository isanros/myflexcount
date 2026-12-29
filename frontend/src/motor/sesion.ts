// Una sesión de entrenamiento: cámara, análisis y cuenta. No conoce React; avisa de los
// cambios a quien se suscriba, y solo cuando cambia algo que se ve en pantalla.
import { ERROR_MODELO, textoAviso, textoErrorCamara } from './avisos';
import { ContadorFlexiones } from './counter.js';
import { textoDepuracion } from './depuracion';
import {
  cargarDetector,
  descartarDetector,
  detectorActual,
  marcaDeTiempo,
  vigilarContexto,
} from './detector';
import { dibujarEsqueleto } from './dibujo';
import { mantenerPantalla, soltarPantalla } from './pantalla';
import { desbloquearAudio, pitar, reanudarAudio } from './sonido';
import type { Camara, Modo, Puntos, Resultado } from './tipos';

export interface EstadoSesion {
  fase: 'reposo' | 'abriendo' | 'activa';
  modo: Modo | null;
  repeticiones: number;
  aviso: string | null;
  /** Problema que ha impedido empezar o ha cortado la serie. */
  error: string | null;
  /** Repeticiones de la última serie terminada, o null si no se ha terminado ninguna. */
  terminada: number | null;
  /** Falso si era un vídeo de prueba o no hubo repeticiones. */
  guardada: boolean;
  espejo: boolean;
  cambiandoCamara: boolean;
  depuracion: string | null;
}

interface Opciones {
  video: HTMLVideoElement;
  lienzo: HTMLCanvasElement;
  depurar: boolean;
  guardar: (repeticiones: number) => void;
}

const EN_REPOSO: EstadoSesion = {
  fase: 'reposo',
  modo: null,
  repeticiones: 0,
  aviso: null,
  error: null,
  terminada: null,
  guardada: false,
  espejo: false,
  cambiandoCamara: false,
  depuracion: null,
};

// El hombro solo roza el borde un instante, al estirar los brazos. El aviso se mantiene
// un rato para que dé tiempo a leerlo.
const DURACION_AVISO_ENCUADRE = 2500;

// Un vídeo grabado puede venir en 4K. Se reduce al tamaño con el que trabaja la cámara:
// va más rápido y la prueba se parece más al uso real.
const LADO_MAXIMO = 640;

export class SesionEntreno {
  estado: EstadoSesion = EN_REPOSO;
  readonly contador = new ContadorFlexiones();

  #oyentes = new Set<() => void>();
  #video: HTMLVideoElement;
  #lienzo: HTMLCanvasElement;
  #depurar: boolean;
  #guardar: (repeticiones: number) => void;

  // Cada sesión (cámara o vídeo de prueba) tiene un número. Si cambia mientras algo
  // asíncrono está pendiente, ese resultado ya no interesa y se descarta.
  #numero = 0;
  #camara: Camara = 'user';
  #flujo: MediaStream | null = null;
  #ultimoFotograma = -1;
  #fallosSeguidos = 0;
  #encuadreHasta = 0;
  #marcasFps: number[] = [];
  #reducido = document.createElement('canvas');

  constructor({ video, lienzo, depurar, guardar }: Opciones) {
    this.#video = video;
    this.#lienzo = lienzo;
    this.#depurar = depurar;
    this.#guardar = guardar;
    video.addEventListener('ended', this.#alAcabarVideo);
    document.addEventListener('visibilitychange', this.#alVolver);
    vigilarContexto(() => this.#recuperarDetector());
  }

  suscribir = (oyente: () => void) => {
    this.#oyentes.add(oyente);
    return () => {
      this.#oyentes.delete(oyente);
    };
  };

  #cambiar(cambios: Partial<EstadoSesion>) {
    const claves = Object.keys(cambios) as (keyof EstadoSesion)[];
    if (claves.every((clave) => Object.is(this.estado[clave], cambios[clave]))) return;
    this.estado = { ...this.estado, ...cambios };
    for (const oyente of this.#oyentes) oyente();
  }

  /** Al salir de la pantalla. Una serie a medias se guarda. */
  destruir() {
    this.#guardarSiHay();
    this.#cerrar();
    this.#video.removeEventListener('ended', this.#alAcabarVideo);
    document.removeEventListener('visibilitychange', this.#alVolver);
    vigilarContexto(null);
  }

  /* ---------- Empezar y terminar ---------- */

  #abrir(modo: Modo) {
    this.#numero += 1;
    this.#ultimoFotograma = -1;
    this.#fallosSeguidos = 0;
    this.#encuadreHasta = 0;
    this.contador.reiniciar();
    this.#cambiar({ ...EN_REPOSO, fase: 'abriendo', modo });
    // Audio y pantalla se piden dentro del toque, antes de cualquier espera.
    desbloquearAudio();
    mantenerPantalla(() => this.estado.modo !== null);
    return this.#numero;
  }

  get #cuenta(): number {
    return this.contador.repeticiones ?? 0;
  }

  #cerrar(cambios: Partial<EstadoSesion> = {}) {
    this.#numero += 1;
    this.#soltarCamara();
    soltarPantalla();
    const video = this.#video;
    video.pause();
    video.srcObject = null;
    if (video.src) {
      URL.revokeObjectURL(video.src);
      video.removeAttribute('src');
      video.load();
    }
    this.#lienzo.getContext('2d')?.clearRect(0, 0, this.#lienzo.width, this.#lienzo.height);
    this.#cambiar({ ...EN_REPOSO, ...cambios });
  }

  /** Las series hechas con un vídeo de prueba no se guardan. */
  #guardarSiHay() {
    if (this.estado.modo !== 'camara' || this.#cuenta < 1) return false;
    this.#guardar(this.#cuenta);
    return true;
  }

  // Un fallo a mitad de serie no debe perder las repeticiones ya hechas.
  #cerrarConError(error: string) {
    const guardada = this.#guardarSiHay();
    this.#cerrar({ error, guardada, terminada: guardada ? this.#cuenta : null });
  }

  async empezar() {
    if (this.estado.modo) return;
    const actual = this.#abrir('camara');
    try {
      if (!(await this.#abrirCamara(this.#camara, actual))) return;
    } catch (error) {
      console.warn(error);
      if (actual === this.#numero) this.#cerrarConError(textoErrorCamara(error));
      return;
    }
    this.#cambiar({ fase: 'activa' });
    await this.#esperarDetectorYAnalizar(actual);
  }

  async cargarVideo(archivo: File) {
    if (this.estado.modo) {
      this.#guardarSiHay();
      this.#cerrar();
    }
    const actual = this.#abrir('video');
    this.#video.src = URL.createObjectURL(archivo);
    this.#cambiar({ fase: 'activa', espejo: false });
    // El vídeo no arranca hasta que el modelo está listo, para no perder el principio.
    if (!(await this.#esperarDetectorYAnalizar(actual))) return;
    try {
      await this.#video.play();
    } catch (error) {
      console.warn(error);
      if (actual === this.#numero) {
        this.#cerrarConError('Este navegador no puede reproducir ese vídeo. Prueba con otro formato.');
      }
    }
  }

  terminar() {
    if (!this.estado.modo) return;
    const guardada = this.#guardarSiHay();
    this.#cerrar({ guardada, terminada: this.#cuenta });
  }

  ponerACero() {
    this.#encuadreHasta = 0;
    this.contador.reiniciar();
    this.#cambiar({ repeticiones: 0 });
    if (this.estado.modo === 'video') {
      this.#cambiar({ aviso: null });
      this.#video.currentTime = 0;
      this.#video.play().catch(() => {});
    }
  }

  async #esperarDetectorYAnalizar(actual: number) {
    if (!detectorActual()) this.#cambiar({ aviso: 'Cargando el modelo…' });
    try {
      await cargarDetector();
    } catch (error) {
      console.error(error);
      if (actual === this.#numero) this.#cerrarConError(ERROR_MODELO);
      return false;
    }
    if (actual !== this.#numero) return false;
    this.#cambiar({ aviso: null });
    requestAnimationFrame(() => this.#analizar(actual));
    return true;
  }

  async #recuperarDetector() {
    descartarDetector();
    if (!this.estado.modo) return; // se volverá a cargar al empezar
    const actual = this.#numero;
    this.#fallosSeguidos += 1;
    this.#cambiar({ aviso: 'Reiniciando la detección…' });
    try {
      if (this.#fallosSeguidos > 3) throw new Error('La detección falla de forma repetida');
      await cargarDetector();
      if (actual === this.#numero) this.#cambiar({ aviso: null });
    } catch (error) {
      console.error(error);
      if (actual === this.#numero) this.#cerrarConError(ERROR_MODELO);
    }
  }

  /* ---------- Cámara ---------- */

  #soltarCamara() {
    const anterior = this.#flujo;
    this.#flujo = null;
    anterior?.getTracks().forEach((pista) => pista.stop());
  }

  async #abrirCamara(cual: Camara, actual: number) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw Object.assign(new Error('getUserMedia no disponible'), { name: 'SinSoporte' });
    }
    this.#soltarCamara(); // iOS no permite tener las dos cámaras abiertas a la vez
    const nuevo = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: cual, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
    });
    if (actual !== this.#numero) {
      nuevo.getTracks().forEach((pista) => pista.stop());
      return false;
    }
    this.#flujo = nuevo;
    const pista = nuevo.getVideoTracks()[0];
    pista.addEventListener('ended', () => {
      if (this.#flujo === nuevo && !document.hidden) this.#reabrirCamara();
    });
    const orientacion = pista.getSettings?.().facingMode ?? cual;
    this.#cambiar({ espejo: orientacion !== 'environment' });
    this.#video.srcObject = nuevo;
    await this.#video.play();
    return actual === this.#numero;
  }

  async #reabrirCamara() {
    const actual = this.#numero;
    try {
      await this.#abrirCamara(this.#camara, actual);
    } catch (error) {
      if (actual === this.#numero) this.#cerrarConError(textoErrorCamara(error));
    }
  }

  async cambiarCamara() {
    const actual = this.#numero;
    const anterior = this.#camara;
    this.#cambiar({ cambiandoCamara: true });
    try {
      this.#camara = anterior === 'user' ? 'environment' : 'user';
      await this.#abrirCamara(this.#camara, actual);
    } catch (error) {
      console.warn('No se ha podido cambiar de cámara:', error);
      this.#camara = anterior;
      if (actual === this.#numero) await this.#reabrirCamara();
    } finally {
      this.#cambiar({ cambiandoCamara: false });
    }
  }

  #alVolver = () => {
    if (document.hidden || !this.estado.modo) return;
    mantenerPantalla(() => this.estado.modo !== null);
    reanudarAudio();
    if (this.estado.modo !== 'camara' || !this.#flujo) return;
    if (this.#flujo.getVideoTracks()[0].readyState === 'ended') this.#reabrirCamara();
    else this.#video.play().catch(() => {});
  };

  /* ---------- Análisis de cada fotograma ---------- */

  #imagenParaAnalizar(ancho: number, alto: number) {
    const escala = LADO_MAXIMO / Math.max(ancho, alto);
    if (this.estado.modo !== 'video' || escala >= 1) return this.#video;
    const reducido = this.#reducido;
    reducido.width = Math.round(ancho * escala);
    reducido.height = Math.round(alto * escala);
    reducido.getContext('2d')?.drawImage(this.#video, 0, 0, reducido.width, reducido.height);
    return reducido;
  }

  #avisoDelFotograma(r: Resultado, tiempo: number) {
    if (r.muyArriba) this.#encuadreHasta = tiempo + DURACION_AVISO_ENCUADRE;
    if (tiempo < this.#encuadreHasta) return 'Aleja el móvil';
    return r.avisar ? textoAviso(r) : null;
  }

  #analizar(actual: number) {
    if (actual !== this.#numero) return;
    requestAnimationFrame(() => this.#analizar(actual));
    const video = this.#video;
    const detector = detectorActual();
    if (!detector || video.readyState < 2 || !video.videoWidth) return;
    if (video.currentTime === this.#ultimoFotograma) return;
    this.#ultimoFotograma = video.currentTime;

    const ancho = video.videoWidth;
    const alto = video.videoHeight;
    const tiempo = marcaDeTiempo();
    let puntos: Puntos;
    try {
      puntos = detector.detectForVideo(this.#imagenParaAnalizar(ancho, alto), tiempo).landmarks[0] ?? null;
      this.#fallosSeguidos = 0;
    } catch (error) {
      console.error(error);
      this.#recuperarDetector();
      return;
    }

    const r = this.contador.procesar(puntos, ancho, alto, tiempo) as Resultado;
    if (r.nuevaRepeticion) pitar();
    this.#cambiar({
      repeticiones: r.repeticiones,
      ...(video.ended ? {} : { aviso: this.#avisoDelFotograma(r, tiempo) }),
      ...(this.#depurar ? { depuracion: textoDepuracion(r, this.#contarFps(tiempo)) } : {}),
    });
    dibujarEsqueleto(this.#lienzo, puntos, r, ancho, alto, this.contador.config.visibilidadMin);
  }

  #contarFps(tiempo: number) {
    this.#marcasFps.push(tiempo);
    this.#marcasFps = this.#marcasFps.filter((t) => tiempo - t < 1000);
    return this.#marcasFps.length;
  }

  #alAcabarVideo = () => {
    if (this.estado.modo !== 'video') return;
    this.#cambiar({ aviso: `Fin del vídeo: ${this.#cuenta}. «Poner a cero» lo repite` });
  };
}
