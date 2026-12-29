// Versiones nuevas de la app. Solo entran con la app en reposo: nunca cortan una serie.
import { registerSW } from 'virtual:pwa-register';

let ocupada = false;
let hayVersion = false;
let actualizar: ((recargar?: boolean) => Promise<void>) | null = null;
let registro: ServiceWorkerRegistration | undefined;

function aplicar() {
  if (hayVersion && !ocupada) void actualizar?.(true);
}

/** La pantalla de entrenar avisa al abrirse y al cerrarse. */
export function marcarOcupada(valor: boolean) {
  ocupada = valor;
  aplicar();
}

export function prepararActualizaciones() {
  actualizar = registerSW({
    immediate: true,
    onNeedRefresh() {
      hayVersion = true;
      aplicar();
    },
    onRegisteredSW(_, nuevo) {
      registro = nuevo;
    },
    onRegisterError(error) {
      console.warn('Sin modo sin conexión:', error);
    },
  });
  document.addEventListener('visibilitychange', () => {
    // Una app instalada puede pasar días sin recargarse.
    if (!document.hidden) registro?.update().catch(() => {});
  });
}
