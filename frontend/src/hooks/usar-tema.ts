import { useState } from 'react';

export type Tema = 'sistema' | 'claro' | 'oscuro';
const CLAVE = 'flexiones:tema';

function leer(): Tema {
  try {
    const valor = localStorage.getItem(CLAVE);
    return valor === 'claro' || valor === 'oscuro' ? valor : 'sistema';
  } catch {
    return 'sistema';
  }
}

/** El tema lo aplica public/tema.js; aquí solo se elige. */
export function useTema() {
  const [tema, setTema] = useState(leer);
  const cambiar = (nuevo: Tema) => {
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch {
      // Sin almacenamiento se queda el del sistema.
    }
    setTema(nuevo);
    window.dispatchEvent(new Event('flexiones:tema'));
  };
  return [tema, cambiar] as const;
}
