import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts';
import type { Dia } from '@/api/cliente';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ChartContainer, ChartTooltip } from '@/components/ui/chart';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatearDia, rangoDias, sumarDias } from '@/datos/fechas';
import { marcasEje } from '@/datos/marcas-eje';
import { flexiones, numero, series } from '@/datos/textos';

const PERIODOS = [7, 30, 90] as const;

interface Punto {
  dia: string;
  repeticiones: number;
  series: number;
  objetivo: number;
}

function Detalle({ active, payload }: { active?: boolean; payload?: readonly { payload?: Punto }[] }) {
  const punto = payload?.[0]?.payload;
  if (!active || !punto) return null;
  return (
    <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 text-xs shadow-md">
      <p className="text-muted-foreground first-letter:uppercase">
        {formatearDia(punto.dia, { weekday: 'long', day: 'numeric', month: 'long' })}
      </p>
      <p className="mt-1 text-sm font-semibold tabular-nums">{flexiones(punto.repeticiones)}</p>
      <p className="text-muted-foreground tabular-nums">
        {series(punto.series)} · objetivo {numero(punto.objetivo)}
      </p>
    </div>
  );
}

export function GraficaDias({ hoy, dias, objetivo }: { hoy: string; dias: Map<string, Dia>; objetivo: number }) {
  const [periodo, setPeriodo] = useState<number>(30);
  const puntos: Punto[] = rangoDias(sumarDias(hoy, 1 - periodo), hoy).map(
    (dia) => dias.get(dia) ?? { dia, repeticiones: 0, series: 0, objetivo },
  );
  const total = puntos.reduce((suma, p) => suma + p.repeticiones, 0);
  const marcas = marcasEje(Math.max(objetivo, ...puntos.map((p) => p.repeticiones)));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Flexiones por día</CardTitle>
        <CardDescription className="tabular-nums">
          {numero(total)} en {periodo} días · media de {numero(Math.round(total / periodo))} al día
        </CardDescription>
        <CardAction>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={String(periodo)}
            onValueChange={(valor) => valor && setPeriodo(Number(valor))}
            aria-label="Periodo"
          >
            {PERIODOS.map((n) => (
              <ToggleGroupItem key={n} value={String(n)} aria-label={`${n} días`} className="px-3">
                {n} d
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent className="px-3 sm:px-6">
        <ChartContainer
          config={{ repeticiones: { label: 'Flexiones', color: 'var(--primary)' } }}
          className="aspect-auto h-60 w-full"
          role="img"
          aria-label={`Flexiones por día en los últimos ${periodo} días. El detalle está en Historial.`}
        >
          <BarChart data={puntos} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap={periodo > 30 ? 1 : 2}>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="dia"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={periodo === 7 ? 0 : 28}
              tickFormatter={(dia: string) =>
                formatearDia(dia, periodo === 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' })
              }
            />
            <YAxis
              width={36}
              tickLine={false}
              axisLine={false}
              ticks={marcas}
              domain={[0, marcas.at(-1)!]}
              tickFormatter={(n: number) => numero(n)}
            />
            <ChartTooltip content={<Detalle />} cursor={{ fill: 'var(--muted)' }} isAnimationActive={false} />
            <Bar dataKey="repeticiones" fill="var(--color-repeticiones)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            <ReferenceLine y={objetivo} stroke="var(--muted-foreground)" strokeWidth={1.5} strokeDasharray="6 4" />
          </BarChart>
        </ChartContainer>
        {/* Fuera del dibujo: dentro taparía las barras de los últimos días. */}
        <p className="text-muted-foreground mt-2 flex items-center justify-end gap-2 text-xs tabular-nums">
          <span className="border-muted-foreground w-6 border-t-[1.5px] border-dashed" aria-hidden />
          Objetivo: {numero(objetivo)} al día
        </p>
      </CardContent>
    </Card>
  );
}
