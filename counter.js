// Lógica de conteo de flexiones. Módulo puro: no usa DOM, cámara ni MediaPipe.

export const CONFIG = {
  // De lado: ángulo del codo (grados) y subida del hombro
  codoAbajo: 90, // por debajo: ABAJO
  codoArriba: 120, // por encima: ARRIBA
  ladoSubidaMin: 0.15, // lo que tiene que subir el hombro, en largos de torso

  // De lado: postura (grados)
  inclinacionMax: 35, // línea hombro-cadera respecto a la horizontal
  cuerpoRectoMin: 150, // ángulo hombro-cadera-tobillo; solo si el tobillo se ve bien

  // De frente: altura del hombro sobre la mano, medida en anchos de hombros
  frenteAbajo: 0.6, // por debajo: ABAJO
  frenteArriba: 1, // por encima: ARRIBA
  frenteSubidaMin: 0.4, // lo que tiene que subir el hombro para que sea una flexión

  // Vista: ancho de hombros dividido por la distancia hombros-cadera
  separacionFrente: 0.5, // por encima: de frente; por debajo: de lado

  // Calidad de los puntos (visibilidad de 0 a 1)
  visibilidadMin: 0.5, // por debajo, el punto se da por perdido
  visibilidadManoFrente: 0.25, // de frente la mano se ve peor, pero la medida sigue siendo buena
  visibilidadTobillo: 0.8, // a partir de aquí se usa el tobillo; si no, se ignora
  ventajaCambioLado: 0.1, // visibilidad extra que necesita el otro lado para cambiar a él

  // Encuadre
  margenSuperior: 0.1, // parte alta de la imagen en la que el hombro está demasiado arriba

  // Tiempos (milisegundos)
  suavizadoMs: 60, // más alto = medida más estable, pero con más retraso
  graciaMs: 400, // lo que tiene que durar un problema para avisar, o un cambio de vista
  memoriaMs: 2000, // pérdida de puntos que se tolera sin anular la repetición en curso
};

export const ESTADO = { NINGUNO: 'NINGUNO', ARRIBA: 'ARRIBA', ABAJO: 'ABAJO' };

export const VISTA = { LADO: 'LADO', FRENTE: 'FRENTE' };

export const MOTIVO = {
  SIN_PERSONA: 'SIN_PERSONA',
  PUNTOS_PERDIDOS: 'PUNTOS_PERDIDOS',
  NO_HORIZONTAL: 'NO_HORIZONTAL',
  CUERPO_DOBLADO: 'CUERPO_DOBLADO',
};

// Índices de los puntos en MediaPipe Pose Landmarker. El tobillo es opcional.
export const LADOS = {
  izquierdo: { hombro: 11, codo: 13, muneca: 15, cadera: 23, tobillo: 27 },
  derecho: { hombro: 12, codo: 14, muneca: 16, cadera: 24, tobillo: 28 },
};
const OBLIGATORIOS = ['hombro', 'codo', 'muneca', 'cadera'];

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

const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const medio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function leerLado(puntos, nombre, visibilidadMin) {
  const perdidos = [];
  let suma = 0;
  for (const parte of OBLIGATORIOS) {
    const visibilidad = puntos[LADOS[nombre][parte]].visibilidad;
    suma += visibilidad;
    if (visibilidad < visibilidadMin) perdidos.push(parte);
  }
  return { nombre, perdidos, visibilidad: suma / OBLIGATORIOS.length };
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
    this.vista = null;
    this.vistaDudosaDesde = null;
    this.problemaDesde = null;
    this.posturaMalaDesde = null;
    this.#anularRepeticion();
  }

  #anularRepeticion() {
    this.estado = ESTADO.NINGUNO;
    this.fondo = null; // dónde estaban el hombro y la mano en el punto más bajo
    this.#olvidarMedida();
  }

  #olvidarMedida() {
    this.medida = null; // de lado, ángulo del codo; de frente, altura del hombro sobre la mano
    this.ultimasMedidas = [];
    this.tiempoMedida = null;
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

    // A píxeles antes de medir: en coordenadas 0-1 la relación de aspecto deforma los ángulos.
    const px = puntos.map((p) => ({
      x: p.x * ancho,
      y: p.y * alto,
      visibilidad: p.visibility ?? 0,
      dentro: p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1,
    }));

    const separacion = this.#actualizarVista(px, tiempo);
    if (!this.vista) {
      return this.#interrumpir(tiempo, MOTIVO.PUNTOS_PERDIDOS, { perdidos: ['cadera'] });
    }
    const datos = { separacion };
    return this.vista === VISTA.FRENTE
      ? this.#procesarFrente(px, alto, tiempo, datos)
      : this.#procesarLado(px, alto, tiempo, datos);
  }

  // De frente los hombros se ven separados; de lado, uno tapa al otro.
  #actualizarVista(px, tiempo) {
    const { visibilidadMin, separacionFrente, graciaMs } = this.config;
    const { izquierdo: i, derecho: d } = LADOS;
    const visible = (indice) => px[indice].visibilidad >= visibilidadMin;
    let separacion = null;
    let vista = this.vista;

    if (visible(i.hombro) !== visible(d.hombro)) {
      vista = VISTA.LADO;
    } else if ([i.hombro, d.hombro, i.cadera, d.cadera].every(visible)) {
      const torso = distancia(medio(px[i.hombro], px[d.hombro]), medio(px[i.cadera], px[d.cadera]));
      separacion = Math.abs(px[i.hombro].x - px[d.hombro].x) / Math.max(torso, 1);
      vista = separacion > separacionFrente ? VISTA.FRENTE : VISTA.LADO;
    }

    if (vista === this.vista) {
      this.vistaDudosaDesde = null;
    } else {
      // Solo cambia si la vista nueva se mantiene, para no saltar por un fotograma malo.
      this.vistaDudosaDesde ??= tiempo;
      if (!this.vista || tiempo - this.vistaDudosaDesde >= graciaMs) {
        this.vista = vista;
        this.vistaDudosaDesde = null;
        this.#anularRepeticion(); // cada vista usa una medida distinta
      }
    }
    return separacion;
  }

  #procesarLado(px, alto, tiempo, datos) {
    const { config } = this;
    const lado = this.#elegirLado(px);
    Object.assign(datos, { lado: lado.nombre, visibilidad: lado.visibilidad, perdidos: lado.perdidos });
    if (lado.perdidos.length) return this.#interrumpir(tiempo, MOTIVO.PUNTOS_PERDIDOS, datos);

    const [hombro, codo, muneca, cadera, tobillo] = Object.values(LADOS[lado.nombre]).map((i) => px[i]);
    datos.codoBruto = angulo(hombro, codo, muneca);
    datos.inclinacion = inclinacion(hombro, cadera);
    if (tobillo.visibilidad >= config.visibilidadTobillo && tobillo.dentro) {
      datos.cuerpo = angulo(hombro, cadera, tobillo);
    }
    this.#suavizar(datos.codoBruto, tiempo);

    if (!(datos.inclinacion < config.inclinacionMax)) {
      return this.#interrumpir(tiempo, MOTIVO.NO_HORIZONTAL, datos);
    }
    if (datos.cuerpo !== undefined && !(datos.cuerpo > config.cuerpoRectoMin)) {
      return this.#interrumpir(tiempo, MOTIVO.CUERPO_DOBLADO, datos);
    }

    datos.muyArriba = hombro.y < config.margenSuperior * alto;
    let nuevaRepeticion = false;
    if (this.medida < config.codoAbajo) this.estado = ESTADO.ABAJO;
    if (this.estado === ESTADO.ABAJO && !(this.fondo?.hombro > hombro.y)) {
      this.fondo = { hombro: hombro.y, torso: Math.max(distancia(hombro, cadera), 1) };
    }
    if (this.medida > config.codoArriba) {
      if (this.estado === ESTADO.ABAJO) {
        // Cerca del suelo el modelo confunde a veces el brazo y lo ve estirado. Si el hombro
        // no ha subido es un error: sigue ABAJO y espera a la subida de verdad.
        const sube = (this.fondo.hombro - hombro.y) / this.fondo.torso;
        nuevaRepeticion = sube >= config.ladoSubidaMin;
        if (!nuevaRepeticion) return this.#aceptar(datos, false);
      }
      this.estado = ESTADO.ARRIBA;
      this.fondo = null;
    }
    return this.#aceptar(datos, nuevaRepeticion);
  }

  // Desde delante el ángulo del codo engaña: con los codos pegados al cuerpo, el brazo parece
  // recto también abajo. Se mide cuánto se acercan los hombros a las manos.
  #procesarFrente(px, alto, tiempo, datos) {
    const { config } = this;
    const hombros = Object.values(LADOS).map((l) => px[l.hombro]);
    const manos = Object.values(LADOS).map((l) => px[l.muneca]);
    const visibles = [0, 1].filter(
      (i) =>
        hombros[i].visibilidad >= config.visibilidadMin &&
        manos[i].visibilidad >= config.visibilidadManoFrente,
    );
    datos.visibilidad = Math.max(...manos.map((m) => m.visibilidad));
    if (!visibles.length) {
      const sinHombros = hombros.every((h) => h.visibilidad < config.visibilidadMin);
      datos.perdidos = [sinHombros ? 'hombro' : 'muneca'];
      return this.#interrumpir(tiempo, MOTIVO.PUNTOS_PERDIDOS, datos);
    }

    const anchoHombros = Math.max(distancia(...hombros), 1);
    // El brazo más estirado manda: a veces el modelo falla en uno solo.
    datos.alturaBruta = Math.max(...visibles.map((i) => (manos[i].y - hombros[i].y) / anchoHombros));
    this.#suavizar(datos.alturaBruta, tiempo);

    datos.muyArriba = Math.min(...hombros.map((h) => h.y)) < config.margenSuperior * alto;
    const ahora = {
      medida: this.medida,
      hombro: medio(...hombros).y,
      mano: Math.max(...visibles.map((i) => manos[i].y)),
    };
    let nuevaRepeticion = false;
    if (this.medida < config.frenteAbajo) {
      if (this.estado !== ESTADO.ABAJO || this.medida < this.fondo.medida) this.fondo = ahora;
      this.estado = ESTADO.ABAJO;
    } else if (this.medida > config.frenteArriba) {
      if (this.estado === ESTADO.ABAJO) {
        // En una flexión sube el hombro y la mano se queda quieta. De pie, doblando los
        // brazos, ocurre al revés.
        const subeHombro = (this.fondo.hombro - ahora.hombro) / anchoHombros;
        const mueveMano = Math.abs(this.fondo.mano - ahora.mano) / anchoHombros;
        nuevaRepeticion = subeHombro >= config.frenteSubidaMin && subeHombro > mueveMano;
      }
      this.estado = ESTADO.ARRIBA;
    }
    return this.#aceptar(datos, nuevaRepeticion);
  }

  #elegirLado(px) {
    const { visibilidadMin, ventajaCambioLado } = this.config;
    const izquierdo = leerLado(px, 'izquierdo', visibilidadMin);
    const derecho = leerLado(px, 'derecho', visibilidadMin);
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
    this.ultimasMedidas.push(valor);
    if (this.ultimasMedidas.length > 3) this.ultimasMedidas.shift();
    const filtrado = mediana(this.ultimasMedidas);

    if (this.medida === null || !(this.config.suavizadoMs > 0)) {
      this.medida = filtrado;
    } else {
      const dt = Math.max(0, tiempo - this.tiempoMedida);
      const peso = 1 - Math.exp(-dt / this.config.suavizadoMs);
      this.medida += peso * (filtrado - this.medida);
    }
    this.tiempoMedida = tiempo;
  }

  #aceptar(datos, nuevaRepeticion) {
    this.problemaDesde = null;
    this.posturaMalaDesde = null;
    if (nuevaRepeticion) this.repeticiones += 1;
    return this.#resultado({ ...datos, nuevaRepeticion });
  }

  // Un fotograma no válido nunca cambia el estado. Una mala postura que dura más que la gracia
  // anula la repetición en curso. Si solo se han perdido puntos, se conserva más tiempo.
  #interrumpir(tiempo, motivo, datos = {}) {
    const { graciaMs, memoriaMs } = this.config;
    const esPostura = motivo === MOTIVO.NO_HORIZONTAL || motivo === MOTIVO.CUERPO_DOBLADO;
    this.problemaDesde ??= tiempo;
    if (esPostura) this.posturaMalaDesde ??= tiempo;

    const duracion = tiempo - this.problemaDesde;
    const avisar = duracion >= graciaMs;
    const resultado = { ...datos, motivo, avisar, medida: this.medida };
    if ((esPostura && tiempo - this.posturaMalaDesde >= graciaMs) || duracion >= memoriaMs) {
      this.#anularRepeticion();
    } else if (avisar && !esPostura) {
      this.#olvidarMedida(); // la medida ya es vieja, pero el estado se conserva
    }
    return this.#resultado(resultado);
  }

  #resultado(datos) {
    return {
      repeticiones: this.repeticiones,
      estado: this.estado,
      vista: this.vista,
      medida: this.medida, // suavizada: grados de lado, anchos de hombros de frente
      nuevaRepeticion: false,
      motivo: null, // por qué este fotograma no es válido
      avisar: false, // true si el problema dura lo bastante como para mostrarlo
      muyArriba: false, // el hombro roza el borde superior o se sale
      lado: null, // solo de lado
      visibilidad: 0,
      perdidos: [],
      separacion: null,
      codoBruto: null, // solo de lado
      inclinacion: null, // solo de lado
      cuerpo: null, // solo de lado y con el tobillo bien visible
      alturaBruta: null, // solo de frente
      ...datos,
    };
  }
}
