import type { ChangeEvent } from 'react';
import { CONFIG } from '@/motor/counter.js';
import { ETIQUETAS } from '@/motor/depuracion';
import type { SesionEntreno } from '@/motor/sesion';

/** Panel de /entrenar?debug=1: analiza un vídeo grabado y cambia los umbrales al momento. */
export function Depuracion({ sesion, datos }: { sesion: SesionEntreno | null; datos: string | null }) {
  const elegirVideo = (evento: ChangeEvent<HTMLInputElement>) => {
    const archivo = evento.target.files?.[0];
    evento.target.value = ''; // permite volver a elegir el mismo vídeo
    if (archivo) void sesion?.cargarVideo(archivo);
  };

  return (
    <aside className="fixed top-[calc(var(--arriba)+0.4rem)] left-[calc(var(--izquierda)+0.4rem)] z-30 max-h-[55dvh] max-w-[min(17rem,72vw)] overflow-auto rounded-md bg-black/70 p-2 text-xs text-white">
      <label className="mb-1 block">
        Cargar vídeo
        <input type="file" accept="video/*" onChange={elegirVideo} className="block max-w-full" />
      </label>
      <pre className="font-mono whitespace-pre-wrap">{datos ?? 'Sin datos todavía'}</pre>
      <details>
        <summary className="min-h-8 pt-1.5 font-semibold">Umbrales</summary>
        {Object.entries(CONFIG).map(([clave, valor]) => (
          <label key={clave} className="mt-1 flex items-center justify-between gap-2">
            {ETIQUETAS[clave] ?? clave}
            {/* 16 px evita que iOS amplíe la página al enfocar el campo. */}
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              name={clave}
              defaultValue={valor}
              className="w-20 rounded border border-white/30 bg-transparent px-1.5 py-0.5 text-base"
              onChange={({ target }) => {
                if (sesion && Number.isFinite(target.valueAsNumber)) {
                  Object.assign(sesion.contador.config, { [clave]: target.valueAsNumber });
                }
              }}
            />
          </label>
        ))}
      </details>
    </aside>
  );
}
