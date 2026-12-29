import { useSyncExternalStore } from 'react';
import { diaLocal } from '@/datos/fechas';

function suscribir(oyente: () => void) {
  const reloj = setInterval(oyente, 30_000);
  document.addEventListener('visibilitychange', oyente);
  return () => {
    clearInterval(reloj);
    document.removeEventListener('visibilitychange', oyente);
  };
}

/** El día de hoy. Cambia solo a medianoche, aunque la app siga abierta. */
export const useHoy = () => useSyncExternalStore(suscribir, () => diaLocal());
