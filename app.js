// Cámara, dibujo, sonido e interfaz. La lógica de conteo está en counter.js.
import { ContadorFlexiones, CONFIG, LADOS, MOTIVO, VISTA } from './counter.js';

const LIBRERIA = './vendor/mediapipe-tasks-vision-1.5.0/vision_bundle.mjs';
const WASM = new URL('./vendor/mediapipe-tasks-vision-1.5.0/wasm', import.meta.url).href;
const MODELO = new URL('./models/pose_landmarker_lite_float16_v1.task', import.meta.url).href;

const CLAVE_HISTORIAL = 'contador-flexiones:historial';
const DEBUG = new URLSearchParams(location.search).get('debug') === '1';

const $ = (id) => document.getElementById(id);
const video = $('video');
const lienzo = $('esqueleto');
const dibujo = lienzo.getContext('2d');

const contador = new ContadorFlexiones();

// Cada sesión (cámara o vídeo de prueba) tiene un número. Si cambia mientras algo
// asíncrono está pendiente, ese resultado ya no interesa y se descarta.
let sesion = 0;
let modo = null; // null | 'camara' | 'video'
let camara = 'user'; // 'user' = frontal, 'environment' = trasera
let flujo = null;

/* ---------- Mensajes ---------- */

function mostrarMensaje(texto, neutro = false) {
  const el = $('mensaje');
  el.textContent = texto ?? '';
  el.classList.toggle('neutro', neutro);
  el.hidden = !texto;
}

function mostrarAviso(texto) {
  const el = $('aviso');
  // Solo toca el DOM si cambia, para no repetir el aviso a los lectores de pantalla.
  if (el.textContent !== (texto ?? '')) el.textContent = texto ?? '';
  el.hidden = !texto;
}

const NOMBRES = {
  hombro: 'hombro',
  codo: 'codo',
  muneca: 'muñeca',
  cadera: 'cadera',
};

function textoAviso({ motivo, perdidos }) {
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

function textoErrorCamara(error) {
  switch (error?.name) {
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
      return `No se ha podido abrir la cámara (${error?.name ?? 'error desconocido'}). Pulsa Empezar para reintentarlo.`;
  }
}

const ERROR_MODELO =
  'No se ha podido cargar el modelo que detecta la postura.\n' +
  'Comprueba la conexión y recarga la página. Solo hace falta internet la primera vez.';

// El hombro solo roza el borde un instante, al estirar los brazos. El aviso se mantiene
// un rato para que dé tiempo a leerlo.
const DURACION_AVISO_ENCUADRE = 2500;
let encuadreHasta = 0;

function avisoDelFotograma(r, tiempo) {
  if (r.muyArriba) encuadreHasta = tiempo + DURACION_AVISO_ENCUADRE;
  if (tiempo < encuadreHasta) return 'Aleja el móvil';
  return r.avisar ? textoAviso(r) : null;
}

/* ---------- Sonido ---------- */

let audio = null;

// iOS solo permite sonido si el AudioContext arranca dentro de un toque.
function desbloquearAudio() {
  try {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
    const silencio = audio.createBufferSource();
    silencio.buffer = audio.createBuffer(1, 1, audio.sampleRate);
    silencio.connect(audio.destination);
    silencio.start();
  } catch (error) {
    console.warn('Sin sonido:', error);
  }
}

function pitar() {
  if (!audio) return;
  if (audio.state !== 'running') audio.resume().catch(() => {});
  const t = audio.currentTime;
  const oscilador = audio.createOscillator();
  const volumen = audio.createGain();
  oscilador.type = 'square';
  oscilador.frequency.value = 988;
  volumen.gain.setValueAtTime(0.0001, t);
  volumen.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
  volumen.gain.setValueAtTime(0.4, t + 0.1);
  volumen.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  oscilador.connect(volumen).connect(audio.destination);
  oscilador.start(t);
  oscilador.stop(t + 0.16);
}

/* ---------- Pantalla encendida ---------- */

let bloqueo = null;
let pidiendoBloqueo = false;

async function mantenerPantalla() {
  if (!navigator.wakeLock || bloqueo || pidiendoBloqueo || document.hidden) return;
  pidiendoBloqueo = true;
  try {
    const nuevo = await navigator.wakeLock.request('screen');
    if (!modo) {
      nuevo.release();
      return;
    }
    bloqueo = nuevo;
    nuevo.addEventListener('release', () => {
      if (bloqueo === nuevo) bloqueo = null;
    });
  } catch (error) {
    console.info('Wake Lock no disponible:', error?.name);
  } finally {
    pidiendoBloqueo = false;
  }
}

function soltarPantalla() {
  bloqueo?.release().catch(() => {});
  bloqueo = null;
}

/* ---------- Modelo ---------- */

let detector = null;
let cargaDetector = null;
let conexiones = [];
let ultimaMarca = 0;
let fallosSeguidos = 0;

// MediaPipe exige marcas de tiempo siempre crecientes.
function marcaDeTiempo() {
  ultimaMarca = Math.max(performance.now(), ultimaMarca + 1);
  return ultimaMarca;
}

async function crearDetector() {
  const { FilesetResolver, PoseLandmarker } = await import(LIBRERIA);
  conexiones = PoseLandmarker.POSE_CONNECTIONS;
  // Con la ruta explícita, los WASM salen del proyecto. Sin ella, la librería usa su CDN.
  const archivos = await FilesetResolver.forVisionTasks(WASM);

  const crear = async (delegate) => {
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
      if (detector === nuevo) recuperarDetector();
    });
    // La primera detección es lenta: se hace aquí, con una imagen vacía.
    const vacia = document.createElement('canvas');
    vacia.width = vacia.height = 256;
    vacia.getContext('2d').fillRect(0, 0, 256, 256);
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

function cargarDetector() {
  cargaDetector ??= crearDetector().then(
    (nuevo) => (detector = nuevo),
    (error) => {
      cargaDetector = null; // permite reintentar
      throw error;
    },
  );
  return cargaDetector;
}

async function recuperarDetector() {
  const anterior = detector;
  detector = null;
  cargaDetector = null;
  try {
    anterior?.close();
  } catch {
    // El detector ya estaba roto.
  }
  if (!modo) return; // se volverá a cargar al empezar
  const actual = sesion;
  fallosSeguidos += 1;
  mostrarAviso('Reiniciando la detección…');
  try {
    if (fallosSeguidos > 3) throw new Error('La detección falla de forma repetida');
    await cargarDetector();
    if (actual === sesion) mostrarAviso(null);
  } catch (error) {
    console.error(error);
    if (actual === sesion) cerrarConError(ERROR_MODELO);
  }
}

/* ---------- Cámara ---------- */

function soltarCamara() {
  const anterior = flujo;
  flujo = null;
  anterior?.getTracks().forEach((pista) => pista.stop());
}

async function abrirCamara(cual, actual) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw Object.assign(new Error('getUserMedia no disponible'), { name: 'SinSoporte' });
  }
  soltarCamara(); // iOS no permite tener las dos cámaras abiertas a la vez
  const nuevo = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: cual, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
  });
  if (actual !== sesion) {
    nuevo.getTracks().forEach((pista) => pista.stop());
    return false;
  }
  flujo = nuevo;
  const pista = nuevo.getVideoTracks()[0];
  pista.addEventListener('ended', () => {
    if (flujo === nuevo && !document.hidden) reabrirCamara();
  });
  const orientacion = pista.getSettings?.().facingMode ?? cual;
  $('escena').classList.toggle('espejo', orientacion !== 'environment');
  video.srcObject = nuevo;
  await video.play();
  return actual === sesion;
}

async function reabrirCamara() {
  const actual = sesion;
  try {
    await abrirCamara(camara, actual);
  } catch (error) {
    if (actual === sesion) cerrarConError(textoErrorCamara(error));
  }
}

async function cambiarCamara() {
  const boton = $('camara');
  const actual = sesion;
  const anterior = camara;
  const nueva = camara === 'user' ? 'environment' : 'user';
  boton.disabled = true;
  try {
    camara = nueva;
    await abrirCamara(nueva, actual);
  } catch (error) {
    console.warn('No se ha podido cambiar de cámara:', error);
    camara = anterior;
    if (actual === sesion) await reabrirCamara();
  } finally {
    boton.disabled = false;
  }
}

/* ---------- Sesión ---------- */

function abrirSesion(nuevoModo) {
  sesion += 1;
  modo = nuevoModo;
  ultimoFotograma = -1;
  fallosSeguidos = 0;
  encuadreHasta = 0;
  contador.reiniciar();
  pintarContador();
  mostrarMensaje(null);
  mostrarAviso(null);
  return sesion;
}

function mostrarEjercicio() {
  $('inicio').hidden = true;
  $('ejercicio').hidden = false;
  $('camara').hidden = modo !== 'camara';
}

function cerrarSesion() {
  sesion += 1;
  modo = null;
  soltarCamara();
  soltarPantalla();
  video.pause();
  video.srcObject = null;
  if (video.src) {
    URL.revokeObjectURL(video.src);
    video.removeAttribute('src');
    video.load();
  }
  dibujo.clearRect(0, 0, lienzo.width, lienzo.height);
  $('ejercicio').hidden = true;
  $('inicio').hidden = false;
  $('empezar').disabled = false;
  $('empezar').textContent = 'Empezar';
}

// Un fallo a mitad de serie no debe perder las repeticiones ya hechas.
function cerrarConError(texto) {
  const guardada = modo === 'camara' && guardarSerie(contador.repeticiones);
  cerrarSesion();
  mostrarMensaje(guardada ? `${texto}\nSerie guardada: ${enTexto(contador.repeticiones)}.` : texto);
  aplicarActualizacion();
}

async function empezar() {
  if (modo) return;
  const actual = abrirSesion('camara');
  // Audio y pantalla se piden dentro del toque, antes de cualquier espera.
  desbloquearAudio();
  mantenerPantalla();
  $('empezar').disabled = true;
  $('empezar').textContent = 'Abriendo la cámara…';

  try {
    if (!(await abrirCamara(camara, actual))) return;
  } catch (error) {
    console.warn(error);
    if (actual === sesion) cerrarConError(textoErrorCamara(error));
    return;
  }
  mostrarEjercicio();
  await esperarDetectorYAnalizar(actual);
}

async function esperarDetectorYAnalizar(actual) {
  if (!detector) mostrarAviso('Cargando el modelo…');
  try {
    await cargarDetector();
  } catch (error) {
    console.error(error);
    if (actual === sesion) cerrarConError(ERROR_MODELO);
    return false;
  }
  if (actual !== sesion) return false;
  mostrarAviso(null);
  requestAnimationFrame(() => analizar(actual));
  return true;
}

const enTexto = (n) => `${n} ${n === 1 ? 'repetición' : 'repeticiones'}`;

function terminar() {
  const repeticiones = contador.repeticiones;
  const eraVideo = modo === 'video';
  const guardada = !eraVideo && guardarSerie(repeticiones);
  cerrarSesion();
  const cuenta = enTexto(repeticiones);
  if (eraVideo) mostrarMensaje(`Vídeo de prueba: ${cuenta}. No se guarda en el historial.`, true);
  else if (guardada) mostrarMensaje(`Serie guardada: ${cuenta}.`, true);
  else if (repeticiones > 0) mostrarMensaje(`Has hecho ${cuenta}, pero este navegador no deja guardar el historial.`);
  else mostrarMensaje('Serie sin repeticiones: no se ha guardado.', true);
  aplicarActualizacion();
}

function ponerACero() {
  encuadreHasta = 0;
  contador.reiniciar();
  pintarContador();
  if (modo === 'video') {
    mostrarAviso(null);
    video.currentTime = 0;
    video.play().catch(() => {});
  }
}

/* ---------- Análisis de cada fotograma ---------- */

let ultimoFotograma = -1;
let marcasFps = [];

// Un vídeo grabado puede venir en 4K. Se reduce al tamaño con el que trabaja la cámara:
// va más rápido y la prueba se parece más al uso real.
const LADO_MAXIMO = 640;
const reducido = document.createElement('canvas');

function imagenParaAnalizar(ancho, alto) {
  const escala = LADO_MAXIMO / Math.max(ancho, alto);
  if (modo !== 'video' || escala >= 1) return video;
  reducido.width = Math.round(ancho * escala);
  reducido.height = Math.round(alto * escala);
  reducido.getContext('2d').drawImage(video, 0, 0, reducido.width, reducido.height);
  return reducido;
}

function analizar(actual) {
  if (actual !== sesion) return;
  requestAnimationFrame(() => analizar(actual));
  if (!detector || video.readyState < 2 || !video.videoWidth) return;
  if (video.currentTime === ultimoFotograma) return;
  ultimoFotograma = video.currentTime;

  const ancho = video.videoWidth;
  const alto = video.videoHeight;
  const tiempo = marcaDeTiempo();
  let puntos;
  try {
    puntos = detector.detectForVideo(imagenParaAnalizar(ancho, alto), tiempo).landmarks[0] ?? null;
    fallosSeguidos = 0;
  } catch (error) {
    console.error(error);
    recuperarDetector();
    return;
  }

  const r = contador.procesar(puntos, ancho, alto, tiempo);
  if (r.nuevaRepeticion) {
    pintarContador();
    pitar();
  }
  if (!video.ended) mostrarAviso(avisoDelFotograma(r, tiempo));
  dibujarEsqueleto(puntos, r, ancho, alto);
  if (DEBUG) pintarDebug(r, tiempo);
}

function pintarContador() {
  const el = $('contador');
  el.textContent = contador.repeticiones;
  el.classList.toggle('tres-cifras', contador.repeticiones > 99);
}

function dibujarEsqueleto(puntos, r, ancho, alto) {
  if (lienzo.width !== ancho || lienzo.height !== alto) {
    lienzo.width = ancho;
    lienzo.height = alto;
  }
  dibujo.clearRect(0, 0, ancho, alto);
  if (!puntos) return;

  const grosor = Math.max(ancho, alto) / 160;
  const visible = (i) => puntos[i].visibility >= contador.config.visibilidadMin;
  const linea = (a, b) => {
    if (!visible(a) || !visible(b)) return;
    dibujo.beginPath();
    dibujo.moveTo(puntos[a].x * ancho, puntos[a].y * alto);
    dibujo.lineTo(puntos[b].x * ancho, puntos[b].y * alto);
    dibujo.stroke();
  };

  dibujo.lineCap = 'round';
  dibujo.lineWidth = grosor * 0.6;
  dibujo.strokeStyle = 'rgb(255 255 255 / 0.55)';
  for (const { start, end } of conexiones) {
    if (start > 10 && end > 10) linea(start, end); // sin los puntos de la cara
  }

  // Resalta los puntos que se usan: un lado del cuerpo, o los dos brazos si está de frente.
  const color = r.motivo ? '#ffb84d' : '#c8f04a';
  dibujo.lineWidth = grosor * 1.4;
  dibujo.strokeStyle = color;
  dibujo.fillStyle = color;
  const cadena = (indices) => {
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

/* ---------- Historial ---------- */

function leerHistorial() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE_HISTORIAL));
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

function guardarSerie(repeticiones) {
  if (repeticiones < 1) return false;
  try {
    const historial = leerHistorial();
    historial.push({ fecha: new Date().toISOString(), repeticiones });
    localStorage.setItem(CLAVE_HISTORIAL, JSON.stringify(historial));
  } catch (error) {
    console.error('No se ha podido guardar la serie:', error);
    return false;
  }
  pintarHistorial();
  return true;
}

function pintarHistorial() {
  const historial = leerHistorial();
  const formato = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
  $('historial-vacio').hidden = historial.length > 0;
  $('exportar').hidden = historial.length === 0;
  $('historial-lista').replaceChildren(
    ...historial.reverse().map(({ fecha, repeticiones }) => {
      const fila = document.createElement('li');
      const cuando = document.createElement('time');
      cuando.dateTime = fecha;
      cuando.textContent = formato.format(new Date(fecha));
      const cuantas = document.createElement('strong');
      cuantas.textContent = repeticiones;
      fila.append(cuando, cuantas);
      return fila;
    }),
  );
}

async function exportarCsv() {
  const dos = (n) => String(n).padStart(2, '0');
  const filas = leerHistorial().map(({ fecha, repeticiones }) => {
    const d = new Date(fecha);
    const dia = `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
    return `${dia} ${dos(d.getHours())}:${dos(d.getMinutes())};${repeticiones}`;
  });
  // Punto y coma y BOM: así Excel y Numbers en español lo abren en columnas.
  const texto = `\uFEFF${['fecha;repeticiones', ...filas].join('\r\n')}\r\n`;
  const archivo = new File([texto], 'flexiones.csv', { type: 'text/csv' });

  // En iOS, el menú de compartir es la vía fiable para guardar un archivo desde una app instalada.
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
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

/* ---------- Depuración (?debug=1) ---------- */

const ETIQUETAS = {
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

function prepararDebug() {
  document.body.classList.add('con-debug');
  $('debug').hidden = false;
  for (const [clave, valor] of Object.entries(CONFIG)) {
    const etiqueta = document.createElement('label');
    const campo = document.createElement('input');
    campo.type = 'number';
    campo.inputMode = 'decimal';
    campo.min = '0';
    campo.step = 'any';
    campo.value = valor;
    campo.name = clave;
    campo.addEventListener('input', () => {
      if (Number.isFinite(campo.valueAsNumber)) contador.config[clave] = campo.valueAsNumber;
    });
    etiqueta.append(ETIQUETAS[clave] ?? clave, campo);
    $('debug-umbrales').append(etiqueta);
  }
  $('debug-archivo').addEventListener('change', (evento) => {
    const [archivo] = evento.target.files;
    evento.target.value = ''; // permite volver a elegir el mismo vídeo
    if (archivo) cargarVideo(archivo);
  });
}

async function cargarVideo(archivo) {
  if (modo) cerrarSesion();
  const actual = abrirSesion('video');
  desbloquearAudio();
  mantenerPantalla();
  $('escena').classList.remove('espejo');
  video.src = URL.createObjectURL(archivo);
  mostrarEjercicio();
  // El vídeo no arranca hasta que el modelo está listo, para no perder el principio.
  if (!(await esperarDetectorYAnalizar(actual))) return;
  try {
    await video.play();
  } catch (error) {
    console.warn(error);
    if (actual === sesion) cerrarConError('Este navegador no puede reproducir ese vídeo. Prueba con otro formato.');
  }
}

video.addEventListener('ended', () => {
  if (modo === 'video') mostrarAviso(`Fin del vídeo: ${contador.repeticiones}. «Poner a cero» lo repite`);
});

function pintarDebug(r, tiempo) {
  marcasFps.push(tiempo);
  marcasFps = marcasFps.filter((t) => tiempo - t < 1000);
  const numero = (n) => (n === null ? '–' : n.toFixed(2));
  const grados = (n) => (n === null ? '–' : `${n.toFixed(0)}°`);
  const medidas =
    r.vista === VISTA.FRENTE
      ? [`altura      ${numero(r.medida)} (bruta ${numero(r.alturaBruta)})`]
      : [
          `codo        ${grados(r.medida)} (bruto ${grados(r.codoBruto)})`,
          `inclinación ${grados(r.inclinacion)}`,
          `cuerpo      ${r.cuerpo === null ? 'sin tobillo' : grados(r.cuerpo)}`,
          `lado        ${r.lado ?? '–'}`,
        ];
  $('debug-datos').textContent = [
    `estado      ${r.estado}`,
    `vista       ${r.vista ?? '–'} (separación ${numero(r.separacion)})`,
    ...medidas,
    `visibilidad ${numero(r.visibilidad)}`,
    `problema    ${r.motivo ?? 'ninguno'}`,
    `FPS         ${marcasFps.length}`,
  ].join('\n');
}

/* ---------- Service worker ---------- */

let registro = null;
let recargaPendiente = false;

// La versión nueva solo entra con la app en reposo: nunca corta una serie.
function aplicarActualizacion() {
  if (modo) return;
  if (recargaPendiente) location.reload();
  else registro?.waiting?.postMessage('ACTIVAR');
}

async function prepararServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let habiaVersion = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (habiaVersion) {
      recargaPendiente = true;
      aplicarActualizacion();
    }
    habiaVersion = true;
  });
  try {
    registro = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  } catch (error) {
    console.warn('Sin modo sin conexión:', error);
    return;
  }
  const vigilar = (trabajador) =>
    trabajador?.addEventListener('statechange', () => {
      if (trabajador.state === 'installed' && navigator.serviceWorker.controller) aplicarActualizacion();
    });
  vigilar(registro.installing);
  registro.addEventListener('updatefound', () => vigilar(registro.installing));
  if (navigator.serviceWorker.controller) aplicarActualizacion();
}

/* ---------- Arranque ---------- */

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  registro?.update().catch(() => {}); // una app instalada puede pasar días sin recargarse
  if (!modo) return;
  mantenerPantalla();
  if (audio && audio.state !== 'running') audio.resume().catch(() => {});
  if (modo !== 'camara' || !flujo) return;
  if (flujo.getVideoTracks()[0].readyState === 'ended') reabrirCamara();
  else video.play().catch(() => {});
});

$('empezar').addEventListener('click', empezar);
$('terminar').addEventListener('click', terminar);
$('cero').addEventListener('click', ponerACero);
$('camara').addEventListener('click', cambiarCamara);
$('exportar').addEventListener('click', exportarCsv);

if (DEBUG) prepararDebug();
pintarHistorial();

// El modelo se adelanta para que Empezar responda antes. Si falla, se reintenta y avisa al pulsarlo.
// El service worker espera a que termine para no descargar dos veces los mismos archivos.
cargarDetector()
  .catch((error) => console.warn('No se ha podido adelantar la carga del modelo:', error))
  .finally(prepararServiceWorker);
