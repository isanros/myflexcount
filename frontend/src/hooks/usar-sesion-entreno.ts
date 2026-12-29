import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SesionEntreno, type EstadoSesion } from '@/motor/sesion';

const nada = () => () => {};

/** Une la sesión, que vive fuera de React, con el vídeo y el lienzo de la pantalla. */
export function useSesionEntreno(guardar: (repeticiones: number) => void, depurar: boolean) {
  const video = useRef<HTMLVideoElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [sesion, setSesion] = useState<SesionEntreno | null>(null);

  const guardarActual = useRef(guardar);
  useEffect(() => {
    guardarActual.current = guardar;
  });

  useEffect(() => {
    const nueva = new SesionEntreno({
      video: video.current!,
      lienzo: lienzo.current!,
      depurar,
      guardar: (repeticiones) => guardarActual.current(repeticiones),
    });
    setSesion(nueva);
    return () => nueva.destruir();
  }, [depurar]);

  const foto = useCallback((): EstadoSesion | null => sesion?.estado ?? null, [sesion]);
  const estado = useSyncExternalStore(sesion?.suscribir ?? nada, foto);
  return { video, lienzo, sesion, estado };
}
