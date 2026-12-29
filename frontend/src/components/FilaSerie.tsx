import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { horaLocal } from '@/datos/fechas';
import { numero } from '@/datos/textos';

interface Props {
  instante: string;
  repeticiones: number;
  pendiente?: boolean;
  etiqueta?: string;
  accion?: ReactNode;
}

export function FilaSerie({ instante, repeticiones, pendiente, etiqueta, accion }: Props) {
  return (
    <li className="flex min-h-12 items-center gap-3 border-t py-1 first:border-t-0">
      <time dateTime={instante} className="text-muted-foreground text-sm tabular-nums">
        {etiqueta && <span className="mr-2">{etiqueta}</span>}
        {horaLocal(new Date(instante))}
      </time>
      {pendiente && <Badge variant="secondary">Pendiente</Badge>}
      <span className="ml-auto font-medium tabular-nums">{numero(repeticiones)}</span>
      {accion}
    </li>
  );
}
