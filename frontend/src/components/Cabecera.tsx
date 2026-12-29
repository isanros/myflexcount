import type { ReactNode } from 'react';

export function Cabecera({ titulo, detalle, accion }: { titulo: string; detalle?: string; accion?: ReactNode }) {
  return (
    <header className="mb-6 flex min-h-10 items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {detalle && <p className="text-muted-foreground mt-0.5 text-sm first-letter:uppercase">{detalle}</p>}
      </div>
      {accion}
    </header>
  );
}
