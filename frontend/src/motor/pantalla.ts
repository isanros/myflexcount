// Mantiene la pantalla encendida durante la serie.
let bloqueo: WakeLockSentinel | null = null;
let pidiendo = false;

export async function mantenerPantalla(sigueHaciendoFalta: () => boolean) {
  if (!navigator.wakeLock || bloqueo || pidiendo || document.hidden) return;
  pidiendo = true;
  try {
    const nuevo = await navigator.wakeLock.request('screen');
    if (!sigueHaciendoFalta()) {
      nuevo.release().catch(() => {});
      return;
    }
    bloqueo = nuevo;
    nuevo.addEventListener('release', () => {
      if (bloqueo === nuevo) bloqueo = null;
    });
  } catch (error) {
    console.info('Wake Lock no disponible:', error);
  } finally {
    pidiendo = false;
  }
}

export function soltarPantalla() {
  bloqueo?.release().catch(() => {});
  bloqueo = null;
}
