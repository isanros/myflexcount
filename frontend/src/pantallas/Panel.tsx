import { Flame, Play } from 'lucide-react';
import { Link } from 'react-router';
import { useDias, usePendientes, useResumen, useSeries } from '@/api/consultas';
import { AvisoError, AvisoPendientes } from '@/components/Avisos';
import { Cabecera } from '@/components/Cabecera';
import { CalendarioAnual } from '@/components/CalendarioAnual';
import { FilaSerie } from '@/components/FilaSerie';
import { GraficaDias } from '@/components/GraficaDias';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { inicioCalendario, sumarPendientes } from '@/datos/calendario';
import { formatearDia, nombreDia } from '@/datos/fechas';
import { sumarAlResumen } from '@/datos/resumen';
import { dias as palabraDias, numero } from '@/datos/textos';
import { useHoy } from '@/hooks/usar-hoy';

const BotonEntrenar = ({ className }: { className?: string }) => (
  <Button asChild size="lg" className={className}>
    <Link to="/entrenar">
      <Play aria-hidden />
      Entrenar
    </Link>
  </Button>
);

function TarjetaHoy({ hechas, objetivo }: { hechas: number; objetivo: number }) {
  const faltan = objetivo - hechas;
  return (
    <Card className="gap-4 md:col-span-2">
      <CardHeader>
        <CardTitle className="text-muted-foreground text-sm font-medium">Hoy</CardTitle>
        <CardAction className="hidden md:block">
          <BotonEntrenar />
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="flex items-baseline gap-2">
          <span className="text-6xl font-semibold tracking-tighter tabular-nums">{numero(hechas)}</span>
          <span className="text-muted-foreground text-lg tabular-nums">de {numero(objetivo)}</span>
        </p>
        <div
          role="progressbar"
          aria-label="Progreso de hoy"
          aria-valuemin={0}
          aria-valuemax={objetivo}
          aria-valuenow={Math.min(hechas, objetivo)}
          className="bg-nivel-0 h-2 overflow-hidden rounded-full"
        >
          <div
            className="bg-primary h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
            style={{ width: `${Math.min(100, (hechas / objetivo) * 100)}%` }}
          />
        </div>
        <p className="text-muted-foreground text-sm">
          {faltan > 0 ? `Te faltan ${numero(faltan)} para cumplir el objetivo.` : 'Objetivo de hoy cumplido.'}
        </p>
        <BotonEntrenar className="h-12 text-base md:hidden" />
      </CardContent>
    </Card>
  );
}

function TarjetaRacha({ racha, cumplidoHoy }: { racha: number; cumplidoHoy: boolean }) {
  const texto = cumplidoHoy
    ? 'Hoy ya cuenta.'
    : racha > 0
      ? 'Cumple el objetivo de hoy para mantenerla.'
      : 'Empieza al cumplir el objetivo de un día.';
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="text-muted-foreground text-sm font-medium">Racha</CardTitle>
        <CardAction>
          <Flame className="text-muted-foreground size-4" aria-hidden />
        </CardAction>
      </CardHeader>
      <CardContent className="flex h-full flex-col gap-4">
        <p className="flex items-baseline gap-2">
          <span className="text-6xl font-semibold tracking-tighter tabular-nums">{numero(racha)}</span>
          <span className="text-muted-foreground text-lg">{palabraDias(racha)}</span>
        </p>
        <p className="text-muted-foreground mt-auto text-sm">{texto}</p>
      </CardContent>
    </Card>
  );
}

const Total = ({ nombre, valor }: { nombre: string; valor: number }) => (
  <div className="px-3 py-4 sm:px-6">
    <dt className="text-muted-foreground text-xs sm:text-sm">{nombre}</dt>
    <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{numero(valor)}</dd>
  </div>
);

export function Panel() {
  const hoy = useHoy();
  const pendientes = usePendientes();
  const consultaResumen = useResumen(hoy);
  const consultaDias = useDias(inicioCalendario(hoy), hoy);
  const consultaSeries = useSeries();
  const consultas = [consultaResumen, consultaDias, consultaSeries];

  const error = consultas.find((c) => c.error)?.error;
  const reintentar = () => consultas.forEach((c) => c.error && c.refetch());
  const cabecera = (
    <>
      <Cabecera titulo="Panel" detalle={formatearDia(hoy, { weekday: 'long', day: 'numeric', month: 'long' })} />
      {error && <AvisoError error={error} reintentar={reintentar} />}
      <AvisoPendientes />
    </>
  );

  if (!consultaResumen.data || !consultaDias.data || !consultaSeries.data) {
    return (
      <>
        {cabecera}
        {error ? (
          <BotonEntrenar className="h-12 w-full text-base md:w-auto" />
        ) : (
          <div role="status" aria-label="Cargando" className="grid gap-4 md:grid-cols-3">
            <Skeleton className="h-60 md:col-span-2" />
            <Skeleton className="h-60" />
            <Skeleton className="h-24 md:col-span-3" />
            <Skeleton className="h-80 md:col-span-3" />
          </div>
        )}
      </>
    );
  }

  const resumen = sumarAlResumen(consultaResumen.data, pendientes, hoy);
  const dias = sumarPendientes(consultaDias.data, pendientes, resumen.objetivo);
  const guardadas = consultaSeries.data.pages[0].series;
  const idsGuardadas = new Set(guardadas.map((s) => s.id));
  const ultimas = [
    ...pendientes.filter((s) => !idsGuardadas.has(s.id)).map((s) => ({ ...s, pendiente: true })),
    ...guardadas.map((s) => ({ ...s, pendiente: false })),
  ]
    .sort((a, b) => Date.parse(b.instante) - Date.parse(a.instante))
    .slice(0, 5);

  return (
    <>
      {cabecera}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="grid gap-4 md:grid-cols-3">
          <TarjetaHoy hechas={resumen.hoy} objetivo={resumen.objetivo} />
          <TarjetaRacha racha={resumen.racha} cumplidoHoy={resumen.hoy >= resumen.objetivo} />
        </div>
        <Card className="py-0">
          <dl className="grid grid-cols-3 divide-x">
            <Total nombre="Esta semana" valor={resumen.semana} />
            <Total nombre="Este mes" valor={resumen.mes} />
            <Total nombre="En total" valor={resumen.total} />
          </dl>
        </Card>
        <GraficaDias hoy={hoy} dias={dias} objetivo={resumen.objetivo} />
        <CalendarioAnual hoy={hoy} dias={dias} />
        <Card className="gap-2">
          <CardHeader>
            <CardTitle>Últimas series</CardTitle>
            <CardAction className="-my-2 -mr-3">
              <Button asChild variant="ghost" size="sm">
                <Link to="/historial">Ver todas</Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            {ultimas.length ? (
              <ul>
                {ultimas.map((s) => (
                  <FilaSerie key={s.id} {...s} etiqueta={nombreDia(s.dia, hoy)} />
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">Aún no hay series. La primera aparecerá aquí al terminarla.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
