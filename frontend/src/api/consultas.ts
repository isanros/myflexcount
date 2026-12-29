import {
  MutationCache,
  QueryCache,
  QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { enviarPendientes, pendientes, suscribirCola, type SeriePendiente } from '@/datos/cola';
import { sumarAlResumen } from '@/datos/resumen';
import { api, ErrorApi, type Resumen } from './cliente';

// Recuerda que en este dispositivo ya se ha entrado: sin conexión se puede entrenar igual.
const CLAVE_CONOCIDO = 'flexiones:conocido';

export function esConocido() {
  try {
    return localStorage.getItem(CLAVE_CONOCIDO) === '1';
  } catch {
    return false;
  }
}

export function marcarConocido(valor: boolean) {
  try {
    if (valor) localStorage.setItem(CLAVE_CONOCIDO, '1');
    else localStorage.removeItem(CLAVE_CONOCIDO);
  } catch {
    // Solo se pierde el acceso sin conexión.
  }
}

// La sesión ha caducado: se vuelve a la pantalla de acceso.
function alFallar(error: Error) {
  if (error instanceof ErrorApi && error.estado === 401) {
    marcarConocido(false);
    clienteConsultas.setQueryData(['yo'], null);
  }
}

export const clienteConsultas: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError: alFallar }),
  mutationCache: new MutationCache({ onError: alFallar }),
  defaultOptions: {
    queries: {
      // iOS dice a veces que no hay red cuando sí la hay: se intenta siempre.
      networkMode: 'always',
      retry: (veces, error) => veces < 1 && error instanceof ErrorApi && error.estado >= 500,
      staleTime: 30_000,
    },
    mutations: { networkMode: 'always' },
  },
});

const refrescarProgreso = () => clienteConsultas.invalidateQueries({ queryKey: ['progreso'] });

// La serie deja la cola antes de que llegue el resumen nuevo. Se suma al que ya hay para que la
// cifra de hoy no baje y vuelva a subir.
function sumarEnviada(serie: SeriePendiente) {
  for (const [clave, resumen] of clienteConsultas.getQueriesData<Resumen>({ queryKey: ['progreso', 'resumen'] })) {
    if (resumen) clienteConsultas.setQueryData(clave, sumarAlResumen(resumen, [serie], clave[2] as string));
  }
}

/** Envía las series pendientes y, si ha llegado alguna, actualiza el panel. */
export async function sincronizar() {
  if ((await enviarPendientes(sumarEnviada)) > 0) await refrescarProgreso();
}

export function useUsuario() {
  return useQuery({
    queryKey: ['yo'],
    queryFn: async () => {
      try {
        const usuario = await api.yo();
        marcarConocido(true);
        return usuario;
      } catch (error) {
        if (error instanceof ErrorApi && error.estado === 401) {
          marcarConocido(false);
          return null;
        }
        throw error;
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
    // Si arrancó sin conexión, sigue probando para saber si la sesión vale.
    refetchInterval: (consulta) => (consulta.state.status === 'error' ? 15_000 : false),
  });
}

export function useEntrar() {
  return useMutation({
    mutationFn: api.entrar,
    onSuccess: (usuario) => {
      marcarConocido(true);
      clienteConsultas.setQueryData(['yo'], usuario);
    },
  });
}

export function useSalir() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: api.salir,
    onSuccess: () => {
      marcarConocido(false);
      cliente.removeQueries({ queryKey: ['progreso'] });
      cliente.setQueryData(['yo'], null);
    },
  });
}

export const usePendientes = () => useSyncExternalStore(suscribirCola, pendientes);

export function useResumen(hoy: string) {
  return useQuery({ queryKey: ['progreso', 'resumen', hoy], queryFn: () => api.resumen(hoy) });
}

export function useDias(desde: string, hasta: string) {
  return useQuery({ queryKey: ['progreso', 'dias', desde, hasta], queryFn: () => api.dias(desde, hasta) });
}

export function useSeries() {
  return useInfiniteQuery({
    queryKey: ['progreso', 'series'],
    queryFn: ({ pageParam }) => api.series(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (pagina) => pagina.siguiente ?? undefined,
  });
}

export function useBorrarSerie() {
  return useMutation({ mutationFn: api.borrarSerie, onSuccess: refrescarProgreso });
}

export function useCambiarObjetivo() {
  return useMutation({
    mutationFn: ({ repeticiones, desde }: { repeticiones: number; desde: string }) =>
      api.cambiarObjetivo(repeticiones, desde),
    onSuccess: refrescarProgreso,
  });
}
