import type { components } from './esquema';

type Esquemas = components['schemas'];
export type Serie = Esquemas['SerieGuardada'];
export type PaginaSeries = Esquemas['PaginaSeries'];
export type Dia = Esquemas['Dia'];
export type Resumen = Esquemas['Resumen'];
export type Usuario = Esquemas['UsuarioActual'];
export type SerieNueva = Esquemas['SerieNueva'];

export class ErrorApi extends Error {
  /** Código HTTP, o 0 si no ha habido respuesta. */
  readonly estado: number;

  constructor(estado: number, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorApi';
    this.estado = estado;
  }

  /** La Raspberry no responde: apagada, sin red o sin Tailscale. */
  get sinServidor() {
    return this.estado === 0 || this.estado === 502 || this.estado === 504;
  }
}

async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: cuerpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ErrorApi(0, 'No hay conexión con el servidor');
  }
  if (!respuesta.ok) {
    const datos = await respuesta.json().catch(() => null);
    const detalle = typeof datos?.detail === 'string' ? datos.detail : null;
    throw new ErrorApi(respuesta.status, detalle ?? `El servidor ha fallado (${respuesta.status})`);
  }
  return respuesta.status === 204 ? (undefined as T) : respuesta.json();
}

const consulta = (datos: Record<string, string | number | undefined>) => {
  const limpios = Object.entries(datos).filter(([, valor]) => valor !== undefined);
  return `?${new URLSearchParams(limpios.map(([clave, valor]) => [clave, String(valor)]))}`;
};

export const api = {
  entrar: (clave: string) => pedir<Usuario>('POST', '/entrar', { clave }),
  salir: () => pedir<void>('POST', '/salir'),
  yo: () => pedir<Usuario>('GET', '/yo'),
  guardarSerie: (id: string, serie: SerieNueva) => pedir<Serie>('PUT', `/series/${id}`, serie),
  borrarSerie: (id: string) => pedir<void>('DELETE', `/series/${id}`),
  series: (antes?: string, limite = 50) => pedir<PaginaSeries>('GET', `/series${consulta({ antes, limite })}`),
  dias: (desde: string, hasta: string) => pedir<Dia[]>('GET', `/dias${consulta({ desde, hasta })}`),
  resumen: (hoy: string) => pedir<Resumen>('GET', `/resumen${consulta({ hoy })}`),
  cambiarObjetivo: (repeticiones: number, desde: string) =>
    pedir<{ repeticiones: number }>('PUT', '/objetivo', { repeticiones, desde }),
};
