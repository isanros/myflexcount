import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ContadorFlexiones,
  CONFIG,
  ESTADO,
  MOTIVO,
  VISTA,
  LADOS,
  angulo,
  inclinacion,
} from './counter.js';

// Umbrales propios de las pruebas: así puedes ajustar CONFIG en counter.js sin que fallen.
const UMBRALES = {
  codoAbajo: 90,
  codoArriba: 120,
  ladoSubidaMin: 0.15,
  inclinacionMax: 35,
  cuerpoRectoMin: 150,
  frenteAbajo: 0.6,
  frenteArriba: 1,
  frenteSubidaMin: 0.4,
  separacionFrente: 0.5,
  visibilidadMin: 0.5,
  visibilidadManoFrente: 0.25,
  visibilidadTobillo: 0.8,
  ventajaCambioLado: 0.1,
  margenSuperior: 0.1,
  suavizadoMs: 60,
  graciaMs: 400,
  memoriaMs: 2000,
};

const FPS = 30;
const VERTICAL = { ancho: 480, alto: 640 };
const HORIZONTAL = { ancho: 640, alto: 480 };

const rad = (grados) => (grados * Math.PI) / 180;
const avanzar = (p, grados, largo) => ({
  x: p.x + largo * Math.cos(rad(grados)),
  y: p.y + largo * Math.sin(rad(grados)),
});

/**
 * Persona de lado con los ángulos exactos que se piden (medidos en píxeles).
 * Por defecto los tobillos no se ven bien, como en una grabación normal desde el suelo.
 */
function pose({
  codo = 170,
  inclinado = 10,
  cuerpo = 175,
  vista = VERTICAL,
  lado = 'izquierdo',
  visibilidad = 0.95,
  visibilidadOtro = 0.2,
  tobillos = 0.3,
  alturaHombro = 0.45, // con los brazos estirados, de 0 (arriba) a 1
  hombroQuieto = false,
  ocultos = [],
} = {}) {
  // La mano no se mueve del suelo: al doblar el codo, lo que baja es el hombro.
  const baja = hombroQuieto ? 40 : 90 - 90 * Math.sin(rad(codo / 2));
  const hombro = { x: vista.ancho * 0.25, y: vista.alto * alturaHombro + baja };
  const cadera = avanzar(hombro, inclinado, 100);
  const tobillo = avanzar(cadera, inclinado + 180 - cuerpo, 100);
  const codoP = avanzar(hombro, 80, 45);
  const muneca = avanzar(codoP, 80 + 180 - codo, 45);

  const puntos = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
  const partes = { hombro, codo: codoP, muneca, cadera, tobillo };
  for (const nombre of Object.keys(LADOS)) {
    for (const [parte, p] of Object.entries(partes)) {
      let v = nombre === lado ? visibilidad : visibilidadOtro;
      if (parte === 'tobillo') v = tobillos;
      if (nombre === lado && ocultos.includes(parte)) v = 0.1;
      puntos[LADOS[nombre][parte]] = { x: p.x / vista.ancho, y: p.y / vista.alto, z: 0, visibility: v };
    }
  }
  return puntos;
}

/**
 * Persona de frente. La altura es la del hombro sobre la mano, en anchos de hombros.
 * En una flexión la mano está fija y se mueve el hombro; con `dePie` ocurre al revés.
 */
function poseFrente({
  altura = 1.3,
  vista = HORIZONTAL,
  dePie = false,
  visibilidadMano = 0.9,
  visibilidadCadera = 0.9,
  brazoRoto = false,
  desplazarY = 0,
} = {}) {
  const anchoHombros = 160;
  const centro = vista.ancho / 2;
  const suelo = vista.alto * 0.9 + desplazarY;
  const hombroY = dePie ? vista.alto * 0.3 : suelo - altura * anchoHombros;
  const manoY = hombroY + altura * anchoHombros;
  const puntos = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0 }));
  Object.values(LADOS).forEach((l, i) => {
    const signo = i ? -1 : 1;
    const poner = (indice, x, y, visibility) => {
      puntos[indice] = { x: x / vista.ancho, y: y / vista.alto, z: 0, visibility };
    };
    const mano = brazoRoto && i === 0 ? hombroY : manoY;
    poner(l.hombro, centro + signo * 80, hombroY, 0.99);
    poner(l.codo, centro + signo * 100, (hombroY + mano) / 2, 0.8);
    poner(l.muneca, centro + signo * 90, mano, visibilidadMano);
    poner(l.cadera, centro + signo * 40, hombroY + 150, visibilidadCadera);
    poner(l.tobillo, centro + signo * 30, hombroY + 160, 0.1);
  });
  return puntos;
}

/** Alimenta el contador fotograma a fotograma, con un reloj propio. */
function simulador({ config, vista = VERTICAL, fps = FPS } = {}) {
  const contador = new ContadorFlexiones({ ...UMBRALES, ...config });
  let tiempo = 0;
  let sumas = 0;
  const fotograma = (opciones) => {
    tiempo += 1000 / fps;
    const crear = opciones?.altura === undefined ? pose : poseFrente;
    const puntos = opciones === null ? null : crear({ vista, ...opciones });
    const r = contador.procesar(puntos, vista.ancho, vista.alto, tiempo);
    if (r.nuevaRepeticion) sumas += 1;
    return r;
  };
  return {
    contador,
    fotograma,
    sumas: () => sumas,
    /** Mueve el codo entre dos ángulos en los segundos indicados. */
    mover(desde, hasta, segundos, opciones = {}) {
      const n = Math.round(segundos * fps);
      let r;
      for (let i = 1; i <= n; i++) {
        r = fotograma({ ...opciones, codo: desde + ((hasta - desde) * i) / n });
      }
      return r;
    },
    mantener(segundos, opciones) {
      let r;
      for (let i = 0; i < Math.round(segundos * fps); i++) r = fotograma(opciones);
      return r;
    },
  };
}

/** Flexión de frente: el hombro baja hasta casi tocar la mano y vuelve. */
function flexionFrente(s, { abajo = 0, arriba = 1.3, ...opciones } = {}) {
  let r;
  const tramo = (desde, hasta) => {
    for (let i = 1; i <= 20; i++) {
      r = s.fotograma({ ...opciones, altura: desde + ((hasta - desde) * i) / 20 });
    }
  };
  tramo(arriba, abajo);
  tramo(abajo, arriba);
  for (let i = 0; i < 6; i++) r = s.fotograma({ ...opciones, altura: arriba });
  return r;
}

function flexion(s, opciones) {
  s.mover(170, 70, 0.7, opciones);
  s.mover(70, 170, 0.7, opciones);
  return s.mantener(0.2, { ...opciones, codo: 170 });
}

test('ángulos: valores conocidos', () => {
  const o = { x: 0, y: 0 };
  assert.ok(Math.abs(angulo({ x: 1, y: 0 }, o, { x: 0, y: 1 }) - 90) < 1e-9);
  assert.ok(Math.abs(angulo({ x: 1, y: 0 }, o, { x: -1, y: 0 }) - 180) < 1e-9);
  assert.equal(inclinacion(o, { x: 5, y: 0 }), 0);
  assert.equal(inclinacion(o, { x: 0, y: -5 }), 90);
  // Da igual hacia qué lado mire la persona.
  assert.ok(Math.abs(inclinacion(o, { x: -1, y: 1 }) - 45) < 1e-9);
});

test('los ángulos se miden en píxeles, no en coordenadas normalizadas', () => {
  for (const vista of [VERTICAL, HORIZONTAL, { ancho: 1920, alto: 1080 }]) {
    const s = simulador({ vista });
    const r = s.fotograma({ codo: 120, inclinado: 20, cuerpo: 160, tobillos: 0.9 });
    assert.ok(Math.abs(r.codoBruto - 120) < 0.01, `codo ${r.codoBruto}`);
    assert.ok(Math.abs(r.inclinacion - 20) < 0.01, `inclinación ${r.inclinacion}`);
    assert.ok(Math.abs(r.cuerpo - 160) < 0.01, `cuerpo ${r.cuerpo}`);
  }
});

test('repetición completa: suma una, y solo al llegar arriba', () => {
  const s = simulador();
  s.mantener(0.5, { codo: 170 });
  s.mover(170, 70, 0.7);
  assert.equal(s.contador.estado, ESTADO.ABAJO);
  assert.equal(s.contador.repeticiones, 0);
  s.mover(70, 170, 0.7);
  s.mantener(0.2, { codo: 170 });
  assert.equal(s.contador.estado, ESTADO.ARRIBA);
  assert.equal(s.contador.repeticiones, 1);
  s.mantener(2, { codo: 170 });
  assert.equal(s.contador.repeticiones, 1);
});

test('diez repeticiones en vertical, horizontal, por ambos lados y a distintos FPS', () => {
  for (const vista of [VERTICAL, HORIZONTAL]) {
    for (const lado of ['izquierdo', 'derecho']) {
      for (const fps of [12, 30, 60]) {
        const s = simulador({ vista, fps });
        for (let i = 0; i < 10; i++) flexion(s, { lado });
        assert.equal(s.contador.repeticiones, 10, `${vista.ancho} ${lado} ${fps} FPS`);
        assert.equal(s.sumas(), 10);
        assert.equal(s.contador.lado, lado);
      }
    }
  }
});

test('media repetición: no cuenta si no baja o no sube del todo', () => {
  const s = simulador();
  s.mantener(0.5, { codo: 170 });
  for (let i = 0; i < 3; i++) {
    s.mover(170, 100, 0.6);
    s.mover(100, 170, 0.6);
  }
  assert.equal(s.contador.repeticiones, 0);

  s.mover(170, 70, 0.7);
  for (let i = 0; i < 3; i++) {
    s.mover(70, 110, 0.6);
    s.mover(110, 70, 0.6);
  }
  assert.equal(s.contador.repeticiones, 0);
  assert.equal(s.contador.estado, ESTADO.ABAJO);

  s.mover(70, 170, 0.7);
  s.mantener(0.2, { codo: 170 });
  assert.equal(s.contador.repeticiones, 1);
});

test('ruido cerca de los umbrales: no suma de más', () => {
  const s = simulador();
  const ruido = (centro) => {
    for (let i = 0; i < 90; i++) s.fotograma({ codo: centro + 8 * Math.sin(i * 2.3) });
  };
  s.mantener(0.5, { codo: 170 });
  ruido(UMBRALES.codoArriba);
  assert.equal(s.contador.repeticiones, 0);
  s.mover(120, 90, 0.6);
  ruido(UMBRALES.codoAbajo);
  assert.equal(s.contador.repeticiones, 0);
  s.mover(90, 70, 0.2);
  s.mover(70, 120, 0.6);
  ruido(UMBRALES.codoArriba);
  s.mantener(0.3, { codo: 170 });
  assert.equal(s.contador.repeticiones, 1);
});

test('un salto de un solo fotograma no cambia el estado, ni a pocos FPS', () => {
  for (const fps of [12, 30, 60]) {
    const s = simulador({ fps });
    s.mantener(0.5, { codo: 170 });
    for (let i = 0; i < 5; i++) {
      s.fotograma({ codo: 20 });
      s.mantener(0.5, { codo: 170 });
    }
    assert.equal(s.contador.estado, ESTADO.ARRIBA);
    assert.equal(s.contador.repeticiones, 0);
  }
});

test('de lado: ver el brazo estirado sin que suba el hombro no cuenta', () => {
  const s = simulador();
  s.mantener(0.5, { codo: 170 });
  s.mover(170, 70, 0.7);
  for (let i = 0; i < 3; i++) {
    s.mover(70, 170, 0.3, { hombroQuieto: true });
    s.mover(170, 70, 0.3, { hombroQuieto: true });
  }
  assert.equal(s.contador.repeticiones, 0);
  assert.equal(s.contador.estado, ESTADO.ABAJO);
  s.mover(70, 170, 0.7);
  s.mantener(0.2, { codo: 170 });
  assert.equal(s.contador.repeticiones, 1);
});

test('persona de pie: doblar los brazos no cuenta y avisa', () => {
  const s = simulador();
  let r;
  for (let i = 0; i < 5; i++) r = flexion(s, { inclinado: 88 });
  assert.equal(s.contador.repeticiones, 0);
  assert.equal(r.motivo, MOTIVO.NO_HORIZONTAL);
  assert.equal(r.avisar, true);
});

test('bajar en plancha y levantarse no cuenta, ni al volver a la plancha', () => {
  const s = simulador();
  s.mantener(0.5, { codo: 170 });
  s.mover(170, 70, 0.7);
  s.mantener(1, { codo: 170, inclinado: 88 });
  s.mantener(1, { codo: 170 });
  assert.equal(s.contador.repeticiones, 0);
  flexion(s);
  assert.equal(s.contador.repeticiones, 1);
});

test('cuerpo doblado, con los tobillos bien visibles: no cuenta', () => {
  const s = simulador();
  let r;
  for (let i = 0; i < 3; i++) r = flexion(s, { cuerpo: 130, tobillos: 0.9 });
  assert.equal(s.contador.repeticiones, 0);
  assert.equal(r.motivo, MOTIVO.CUERPO_DOBLADO);
});

test('límites de postura: a un grado de cada umbral', () => {
  const casos = [
    [{ inclinado: 34 }, 1],
    [{ inclinado: 36 }, 0],
    [{ cuerpo: 151, tobillos: 0.9 }, 1],
    [{ cuerpo: 149, tobillos: 0.9 }, 0],
    [{ cuerpo: 149, tobillos: 0.7 }, 1], // no se ven bien: se ignoran
  ];
  for (const [opciones, esperado] of casos) {
    const s = simulador();
    flexion(s, opciones);
    assert.equal(s.contador.repeticiones, esperado, JSON.stringify(opciones));
  }
});

test('puntos perdidos: avisa y dice cuáles; el tobillo no es obligatorio', () => {
  const s = simulador();
  const r = s.mantener(1, { codo: 170, ocultos: ['muneca', 'cadera', 'tobillo'] });
  assert.equal(r.motivo, MOTIVO.PUNTOS_PERDIDOS);
  assert.deepEqual(r.perdidos, ['muneca', 'cadera']);
  assert.equal(r.avisar, true);
  assert.equal(s.contador.repeticiones, 0);
});

test('perder la pose un momento conserva la repetición; más de 2 segundos la anula', () => {
  for (const perdida of [null, { codo: 170, ocultos: ['codo'] }]) {
    for (const [segundos, esperado] of [[1, 1], [2.5, 0]]) {
      const s = simulador();
      s.mantener(0.5, { codo: 170 });
      s.mover(170, 70, 0.7);
      const r = s.mantener(segundos, perdida);
      assert.equal(r.avisar, true);
      assert.equal(s.contador.repeticiones, 0, 'mientras no se ve, no cuenta');
      s.mantener(0.5, { codo: 170 });
      assert.equal(s.contador.repeticiones, esperado, `${segundos} s`);
    }
  }
});

test('una pérdida muy breve no cuenta por sí misma, ni avisa ni estropea la repetición', () => {
  const s = simulador();
  s.mantener(0.5, { codo: 170 });
  s.mover(170, 70, 0.7);
  const r = s.mantener(0.2, { codo: 70, ocultos: ['codo'] });
  assert.equal(r.avisar, false);
  assert.equal(r.nuevaRepeticion, false);
  s.mover(70, 170, 0.7);
  s.mantener(0.2, { codo: 170 });
  assert.equal(s.contador.repeticiones, 1);
});

test('sin persona en la imagen: avisa y no falla', () => {
  const s = simulador();
  const r = s.mantener(1, null);
  assert.equal(r.motivo, MOTIVO.SIN_PERSONA);
  assert.equal(r.avisar, true);
  assert.equal(s.contador.procesar([], 480, 640, 99999).motivo, MOTIVO.SIN_PERSONA);
});

test('elección de lado: el más visible, sin ir saltando entre los dos', () => {
  const s = simulador();
  s.mantener(0.2, { visibilidad: 0.9, visibilidadOtro: 0.6 });
  assert.equal(s.contador.lado, 'izquierdo');
  s.mantener(0.2, { visibilidad: 0.8, visibilidadOtro: 0.85 });
  assert.equal(s.contador.lado, 'izquierdo');
  s.mantener(0.2, { visibilidad: 0.6, visibilidadOtro: 0.95 });
  assert.equal(s.contador.lado, 'derecho');
  // Si al lado elegido le falta un punto, usa el otro si está completo.
  const r = s.fotograma({ lado: 'derecho', visibilidad: 0.95, visibilidadOtro: 0.75, ocultos: ['muneca'] });
  assert.equal(r.lado, 'izquierdo');
  assert.equal(r.motivo, null);
});

test('los umbrales se pueden cambiar sobre la marcha, sin alterar CONFIG', () => {
  assert.deepEqual(Object.keys(CONFIG), Object.keys(UMBRALES));
  const original = { ...CONFIG };
  const s = simulador();
  s.contador.config.codoAbajo = 120;
  s.mover(170, 105, 0.6);
  s.mover(105, 170, 0.6);
  s.mantener(0.2, { codo: 170 });
  assert.equal(s.contador.repeticiones, 1);
  assert.deepEqual(CONFIG, original);
});

test('reiniciar pone a cero y olvida la repetición en curso', () => {
  const s = simulador();
  flexion(s);
  s.mover(170, 70, 0.7);
  s.contador.reiniciar();
  assert.equal(s.contador.repeticiones, 0);
  s.mantener(0.5, { codo: 170 });
  assert.equal(s.contador.repeticiones, 0);
});

test('de frente: cuenta las repeticiones completas', () => {
  for (const vista of [VERTICAL, HORIZONTAL]) {
    for (const fps of [9, 30, 60]) {
      const s = simulador({ vista, fps });
      for (let i = 0; i < 10; i++) flexionFrente(s);
      assert.equal(s.contador.vista, VISTA.FRENTE);
      assert.equal(s.contador.repeticiones, 10, `${vista.ancho} ${fps} FPS`);
    }
  }
});

test('de frente: medias repeticiones no cuentan', () => {
  const s = simulador();
  for (let i = 0; i < 3; i++) flexionFrente(s, { abajo: 0.8 });
  assert.equal(s.contador.repeticiones, 0);
  for (let i = 0; i < 3; i++) flexionFrente(s, { abajo: 0, arriba: 0.9 });
  assert.equal(s.contador.repeticiones, 0);
});

test('de frente: persona de pie doblando los brazos no cuenta', () => {
  const s = simulador();
  for (let i = 0; i < 5; i++) flexionFrente(s, { dePie: true });
  assert.equal(s.contador.vista, VISTA.FRENTE);
  assert.equal(s.contador.repeticiones, 0);
});

test('de frente: un fallo del modelo en un solo brazo no suma', () => {
  const s = simulador();
  for (let i = 0; i < 60; i++) s.fotograma({ altura: 1.3, brazoRoto: i % 10 < 4 });
  assert.equal(s.contador.estado, ESTADO.ARRIBA);
  assert.equal(s.contador.repeticiones, 0);
});

test('de frente: admite manos poco visibles, pero no manos perdidas', () => {
  const s = simulador();
  flexionFrente(s, { visibilidadMano: 0.3 });
  assert.equal(s.contador.repeticiones, 1);
  const r = flexionFrente(s, { visibilidadMano: 0.1 });
  assert.equal(s.contador.repeticiones, 1);
  assert.equal(r.motivo, MOTIVO.PUNTOS_PERDIDOS);
  assert.deepEqual(r.perdidos, ['muneca']);
});

test('la vista cambia sola, pero no por un fotograma suelto', () => {
  const s = simulador();
  flexion(s);
  assert.equal(s.contador.vista, VISTA.LADO);
  s.mover(170, 70, 0.7);
  s.fotograma({ altura: 1.3 });
  assert.equal(s.contador.vista, VISTA.LADO);
  s.mover(70, 170, 0.7);
  s.mantener(0.2, { codo: 170 });
  assert.equal(s.contador.repeticiones, 2);

  for (let i = 0; i < 20; i++) s.fotograma({ altura: 1.3 });
  assert.equal(s.contador.vista, VISTA.FRENTE);
  flexionFrente(s);
  assert.equal(s.contador.repeticiones, 3);
  s.mantener(1, { codo: 170 });
  assert.equal(s.contador.vista, VISTA.LADO);
  assert.equal(s.contador.repeticiones, 3);
});

test('hombro junto al borde superior o fuera: lo indica y sigue contando', () => {
  const s = simulador();
  assert.equal(s.fotograma({ alturaHombro: 0.45 }).muyArriba, false);
  for (const alturaHombro of [0.05, -0.05]) {
    const r = flexion(s, { alturaHombro });
    assert.equal(r.muyArriba, true);
  }
  assert.equal(s.contador.repeticiones, 2);

  const f = simulador();
  assert.equal(f.fotograma({ altura: 1.3 }).muyArriba, false);
  assert.equal(f.fotograma({ altura: 1.3, desplazarY: -350 }).muyArriba, true);
});
