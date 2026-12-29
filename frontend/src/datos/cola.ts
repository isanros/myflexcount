// Series terminadas que aún no están en el servidor. Se guardan primero aquí, para no perder
// ninguna si la Raspberry no responde, y se envían en cuanto se puede.
import { api, ErrorApi, type SerieNueva } from '@/api/cliente';
import { diaLocal } from './fechas';

export interface SeriePendiente extends SerieNueva {
  id: string;
}

const CLAVE = 'flexiones:pendientes';

let oyentes: (() => void)[] = [];
// Si el navegador no deja escribir, al menos se conservan mientras la app siga abierta.
let soloMemoria: SeriePendiente[] = [];
let foto: SeriePendiente[] | null = null;

function leerGuardadas(): SeriePendiente[] {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

function avisar() {
  foto = null;
  for (const oyente of oyentes) oyente();
}

/** Devuelve la misma lista mientras no cambie, como pide useSyncExternalStore. */
export function pendientes() {
  return (foto ??= [...leerGuardadas(), ...soloMemoria]);
}

export function suscribirCola(oyente: () => void) {
  oyentes.push(oyente);
  return () => {
    oyentes = oyentes.filter((o) => o !== oyente);
  };
}

// Otra pestaña ha cambiado la lista.
window.addEventListener('storage', (evento) => {
  if (evento.key === CLAVE || evento.key === null) avisar();
});

export function anadirSerie(repeticiones: number, fecha = new Date()) {
  const serie: SeriePendiente = {
    id: crypto.randomUUID(),
    repeticiones,
    instante: fecha.toISOString(),
    dia: diaLocal(fecha),
  };
  try {
    localStorage.setItem(CLAVE, JSON.stringify([...leerGuardadas(), serie]));
  } catch (error) {
    console.error('No se ha podido guardar la serie en el móvil:', error);
    soloMemoria.push(serie);
  }
  avisar();
  return serie;
}

export function descartarSerie(id: string) {
  soloMemoria = soloMemoria.filter((s) => s.id !== id);
  const guardadas = leerGuardadas();
  if (guardadas.some((s) => s.id === id)) {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(guardadas.filter((s) => s.id !== id)));
    } catch (error) {
      console.error(error);
    }
  }
  avisar();
}

let enCurso: Promise<number> | null = null;

async function enviarTodas(alEnviar?: (serie: SeriePendiente) => void) {
  let enviadas = 0;
  for (const { id, ...serie } of pendientes()) {
    try {
      await api.guardarSerie(id, serie);
    } catch (error) {
      // Un 422 es culpa de esa serie: se queda a la vista y no bloquea a las demás.
      if (error instanceof ErrorApi && error.estado === 422) continue;
      break; // sin servidor o sin sesión: se reintenta más tarde
    }
    alEnviar?.({ id, ...serie });
    descartarSerie(id);
    enviadas += 1;
  }
  return enviadas;
}

/** Envía lo pendiente y dice cuántas han llegado. Las llamadas simultáneas comparten el envío. */
export function enviarPendientes(alEnviar?: (serie: SeriePendiente) => void): Promise<number> {
  enCurso ??= enviarTodas(alEnviar).finally(() => {
    enCurso = null;
  });
  return enCurso;
}
