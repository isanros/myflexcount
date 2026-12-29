import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from 'cn';
import type { Dia } from '@/api/cliente';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { inicioCalendario, nivel, semanasDelAnio } from '@/datos/calendario';
import { formatearDia, nombreDia, sumarDias } from '@/datos/fechas';
import { dias as palabraDias, flexiones, numero, series } from '@/datos/textos';

const COLOR = ['bg-nivel-0', 'bg-nivel-1', 'bg-nivel-2', 'bg-nivel-3'];
const LEYENDA = ['Nada', 'Menos de la mitad', 'La mitad o más', 'Objetivo cumplido'];
const PASOS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

export function CalendarioAnual({ hoy, dias }: { hoy: string; dias: Map<string, Dia> }) {
  const [elegido, setElegido] = useState<string | null>(null);
  const zona = useRef<HTMLDivElement>(null);
  const semanas = semanasDelAnio(hoy);
  const visible = elegido ?? hoy;
  const datos = dias.get(visible);
  const inicio = inicioCalendario(hoy);
  const cumplidos = [...dias.values()].filter((d) => d.dia >= inicio && nivel(d) === 3).length;

  // En el móvil no cabe el año entero: se empieza por lo más reciente.
  useLayoutEffect(() => {
    if (zona.current) zona.current.scrollLeft = zona.current.scrollWidth;
  }, []);

  const senalar = (evento: PointerEvent<HTMLDivElement>) => {
    const dia = (evento.target as HTMLElement).dataset.dia;
    if (dia) setElegido(dia);
  };
  const mover = (evento: KeyboardEvent) => {
    const paso = PASOS[evento.key];
    if (!paso) return;
    evento.preventDefault();
    const nuevo = sumarDias(visible, paso);
    if (nuevo >= inicio && nuevo <= hoy) setElegido(nuevo);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Último año</CardTitle>
        <CardDescription>
          {numero(cumplidos)} {palabraDias(cumplidos)} con el objetivo cumplido
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div
          ref={zona}
          tabIndex={0}
          role="group"
          aria-label="Calendario del último año. Usa las flechas para recorrer los días."
          className="focus-visible:ring-ring/50 -m-1 overflow-x-auto rounded-md p-1 outline-none focus-visible:ring-[3px]"
          onPointerOver={senalar}
          onPointerDown={senalar}
          onPointerLeave={(evento) => evento.pointerType === 'mouse' && setElegido(null)}
          onKeyDown={mover}
        >
          <div className="grid min-w-[46rem] grid-flow-col grid-cols-[repeat(53,minmax(0,1fr))]" aria-hidden>
            {semanas.map((semana, i) => {
              const mes = semana[0].slice(0, 7);
              const estrena = i > 0 && semanas[i - 1][0].slice(0, 7) !== mes;
              return (
                <div key={semana[0]}>
                  <div className="text-muted-foreground h-5 text-xs whitespace-nowrap">
                    {estrena && i < 51 && formatearDia(semana[0], { month: 'short' })}
                  </div>
                  {semana.map((dia) => (
                    // El hueco entre días forma parte de la casilla, para acertar mejor con el dedo.
                    <div key={dia} data-dia={dia} className="aspect-square p-px">
                      <div
                        className={cn(
                          'pointer-events-none size-full rounded-[3px]',
                          COLOR[nivel(dias.get(dia))],
                          dia === elegido && 'ring-foreground ring-2',
                        )}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm">
          <p aria-live="polite" className="tabular-nums">
            <span className="text-muted-foreground">{nombreDia(visible, hoy)}: </span>
            {datos ? `${flexiones(datos.repeticiones)} en ${series(datos.series)}` : 'sin flexiones'}
          </p>
          <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {LEYENDA.map((texto, i) => (
              <li key={texto} className="flex items-center gap-1.5">
                <span className={cn('size-3 rounded-[3px]', COLOR[i])} />
                {texto}
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
