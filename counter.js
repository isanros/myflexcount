// Lógica de conteo de flexiones. Módulo puro: no usa DOM, cámara ni MediaPipe.

export const CONFIG = {
  // Ángulo del codo (grados)
  codoAbajo: 90, // por debajo: ABAJO
  codoArriba: 155, // por encima: ARRIBA

  // Postura (grados)
  inclinacionMax: 35, // línea hombro-tobillo respecto a la horizontal
  cuerpoRectoMin: 150, // ángulo hombro-cadera-tobillo

  // Calidad de los puntos
  visibilidadMin: 0.5, // de 0 a 1; por debajo, el punto se da por perdido
  ventajaCambioLado: 0.1, // visibilidad extra que necesita el otro lado para cambiar a él

  // Tiempos (milisegundos)
  suavizadoMs: 60, // más alto = codo más estable, pero con más retraso
  graciaMs: 400, // interrupción que se tolera antes de anular la repetición en curso
};

export const ESTADO = { NINGUNO: 'NINGUNO', ARRIBA: 'ARRIBA', ABAJO: 'ABAJO' };

export const MOTIVO = {
  SIN_PERSONA: 'SIN_PERSONA',
  PUNTOS_PERDIDOS: 'PUNTOS_PERDIDOS',
  NO_HORIZONTAL: 'NO_HORIZONTAL',
  CUERPO_DOBLADO: 'CUERPO_DOBLADO',
};

// Índices de los puntos en MediaPipe Pose Landmarker
export const LADOS = {
  izquierdo: { hombro: 11, codo: 13, muneca: 15, cadera: 23, tobillo: 27 },
  derecho: { hombro: 12, codo: 14, muneca: 16, cadera: 24, tobillo: 28 },
};

/** Ángulo en el vértice b, entre 0 y 180 grados. Los puntos van en píxeles. */
export function angulo(a, b, c) {
  const ux = a.x - b.x;
  const uy = a.y - b.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  return (Math.atan2(Math.abs(ux * vy - uy * vx), ux * vx + uy * vy) * 180) / Math.PI;
}

/** Inclinación de la línea a-b respecto a la horizontal, entre 0 y 90 grados. */
export function inclinacion(a, b) {
  return (Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x)) * 180) / Math.PI;
}

function mediana(valores) {
  const orden = [...valores].sort((a, b) => a - b);
  const mitad = orden.length >> 1;
  return orden.length % 2 ? orden[mitad] : (orden[mitad - 1] + orden[mitad]) / 2;
}

function leerLado(puntos, nombre, visibilidadMin) {
  const elegidos = {};
  const perdidos = [];
  let suma = 0;
  for (const [parte, indice] of Object.entries(LADOS[nombre])) {
    const punto = puntos[indice];
    const visibilidad = punto?.visibility ?? 0;
    elegidos[parte] = punto;
    suma += visibilidad;
    if (!(visibilidad >= visibilidadMin)) perdidos.push(parte);
  }
  return { nombre, puntos: elegidos, perdidos, visibilidad: suma / 5 };
}

export class ContadorFlexiones {
  constructor(config = {}) {
    this.config = { ...CONFIG, ...config };
    this.reiniciar();
  }

  /** Pone la cuenta a cero y olvida todo lo anterior. */
  reiniciar() {
    this.repeticiones = 0;
    this.lado = null;
    this.interrumpidoDesde = null;
    this.#anularRepeticion();
  }

  #anularRepeticion() {
    this.estado = ESTADO.NINGUNO;
    this.codo = null;
    this.ultimosCodos = [];
    this.tiempoCodo = null;
  }

  /**
   * Procesa un fotograma.
   * @param {Array<{x:number,y:number,visibility:number}>|null} puntos puntos normalizados (0-1)
   * @param {number} ancho ancho del fotograma en píxeles
   * @param {number} alto alto del fotograma en píxeles
   * @param {number} tiempo milisegundos, siempre creciente
   */
  procesar(puntos, ancho, alto, tiempo) {
    if (!puntos?.length) return this.#interrumpir(tiempo, MOTIVO.SIN_PERSONA);

    const lado = this.#elegirLado(puntos);
    const datos = { lado: lado.nombre, visibilidad: lado.visibilidad, perdidos: lado.perdidos };
    if (lado.perdidos.length) return this.#interrumpir(tiempo, MOTIVO.PUNTOS_PERDIDOS, datos);

    // A píxeles antes de medir: en coordenadas 0-1 la relación de aspecto deforma los ángulos.
    const px = {};
    for (const [parte, p] of Object.entries(lado.puntos)) {
      px[parte] = { x: p.x * ancho, y: p.y * alto };
    }
    datos.codoBruto = angulo(px.hombro, px.codo, px.muneca);
    datos.inclinacion = inclinacion(px.hombro, px.tobillo);
    datos.cuerpo = angulo(px.hombro, px.cadera, px.tobillo);
    this.#suavizar(datos.codoBruto, tiempo);

    if (!(datos.inclinacion < this.config.inclinacionMax)) {
      return this.#interrumpir(tiempo, MOTIVO.NO_HORIZONTAL, datos);
    }
    if (!(datos.cuerpo > this.config.cuerpoRectoMin)) {
      return this.#interrumpir(tiempo, MOTIVO.CUERPO_DOBLADO, datos);
    }

    this.interrumpidoDesde = null;
    let nuevaRepeticion = false;
    if (this.codo < this.config.codoAbajo) {
      this.estado = ESTADO.ABAJO;
    } else if (this.codo > this.config.codoArriba) {
      nuevaRepeticion = this.estado === ESTADO.ABAJO;
      this.estado = ESTADO.ARRIBA;
      if (nuevaRepeticion) this.repeticiones += 1;
    }
    return this.#resultado({ ...datos, nuevaRepeticion });
  }

  #elegirLado(puntos) {
    const { visibilidadMin, ventajaCambioLado } = this.config;
    const izquierdo = leerLado(puntos, 'izquierdo', visibilidadMin);
    const derecho = leerLado(puntos, 'derecho', visibilidadMin);
    const [mejor, otro] =
      derecho.visibilidad > izquierdo.visibilidad ? [derecho, izquierdo] : [izquierdo, derecho];

    let elegido = mejor;
    // Mantiene el lado actual si la diferencia es pequeña, para no ir saltando entre los dos.
    if (otro.nombre === this.lado && mejor.visibilidad - otro.visibilidad < ventajaCambioLado) {
      elegido = otro;
    }
    // Si a ese lado le faltan puntos y al contrario no, usa el completo.
    const contrario = elegido === mejor ? otro : mejor;
    if (elegido.perdidos.length && !contrario.perdidos.length) elegido = contrario;

    this.lado = elegido.nombre;
    return elegido;
  }

  // La mediana de 3 descarta un salto de un solo fotograma; la media exponencial quita el temblor.
  // El peso depende del tiempo transcurrido, así que se comporta igual a 15 que a 60 FPS.
  #suavizar(valor, tiempo) {
    this.ultimosCodos.push(valor);
    if (this.ultimosCodos.length > 3) this.ultimosCodos.shift();
    const filtrado = mediana(this.ultimosCodos);

    if (this.codo === null || !(this.config.suavizadoMs > 0)) {
      this.codo = filtrado;
    } else {
      const dt = Math.max(0, tiempo - this.tiempoCodo);
      const peso = 1 - Math.exp(-dt / this.config.suavizadoMs);
      this.codo += peso * (filtrado - this.codo);
    }
    this.tiempoCodo = tiempo;
  }

  // Un fotograma no válido nunca cambia el estado. Si dura más que la gracia, la repetición
  // en curso se anula: hay que volver a bajar para que cuente.
  #interrumpir(tiempo, motivo, datos = {}) {
    this.interrumpidoDesde ??= tiempo;
    const avisar = tiempo - this.interrumpidoDesde >= this.config.graciaMs;
    const codo = this.codo;
    if (avisar) this.#anularRepeticion();
    return this.#resultado({ ...datos, codo, motivo, avisar });
  }

  #resultado(datos) {
    return {
      repeticiones: this.repeticiones,
      estado: this.estado,
      codo: this.codo,
      nuevaRepeticion: false,
      motivo: null, // por qué este fotograma no es válido
      avisar: false, // true si el problema dura lo bastante como para mostrarlo
      lado: null,
      visibilidad: 0,
      perdidos: [],
      codoBruto: null,
      inclinacion: null,
      cuerpo: null,
      ...datos,
    };
  }
}
