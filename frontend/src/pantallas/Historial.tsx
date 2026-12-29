import { Download, Loader2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { api, type Serie } from '@/api/cliente';
import { useBorrarSerie, usePendientes, useSeries } from '@/api/consultas';
import { AvisoError, AvisoPendientes } from '@/components/Avisos';
import { Cabecera } from '@/components/Cabecera';
import { FilaSerie } from '@/components/FilaSerie';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { descartarSerie } from '@/datos/cola';
import { crearCsv, entregarCsv } from '@/datos/csv';
import { horaLocal, nombreDia } from '@/datos/fechas';
import { numero, repeticiones } from '@/datos/textos';
import { useHoy } from '@/hooks/usar-hoy';

type Fila = Serie & { pendiente: boolean };

async function todasLasSeries() {
  const todas: Serie[] = [];
  let antes: string | undefined;
  do {
    const pagina = await api.series(antes, 500);
    todas.push(...pagina.series);
    antes = pagina.siguiente ?? undefined;
  } while (antes);
  return todas;
}

function agrupar(filas: Fila[]) {
  const grupos = new Map<string, Fila[]>();
  for (const fila of filas) grupos.set(fila.dia, [...(grupos.get(fila.dia) ?? []), fila]);
  return [...grupos];
}

export function Historial() {
  const hoy = useHoy();
  const consulta = useSeries();
  const pendientes = usePendientes();
  const borrar = useBorrarSerie();
  const [aBorrar, setABorrar] = useState<Fila | null>(null);
  const [exportando, setExportando] = useState(false);

  const guardadas = consulta.data?.pages.flatMap((p) => p.series) ?? [];
  const ids = new Set(guardadas.map((s) => s.id));
  const filas: Fila[] = [
    ...pendientes.filter((s) => !ids.has(s.id)).map((s) => ({ ...s, pendiente: true })),
    ...guardadas.map((s) => ({ ...s, pendiente: false })),
  ].sort((a, b) => Date.parse(b.instante) - Date.parse(a.instante));
  const grupos = agrupar(filas);

  const exportar = async () => {
    setExportando(true);
    try {
      const series = [...(await todasLasSeries()), ...pendientes];
      await entregarCsv(crearCsv(series.sort((a, b) => Date.parse(a.instante) - Date.parse(b.instante))));
    } catch (error) {
      toast.error('No se ha podido exportar', { description: error instanceof Error ? error.message : undefined });
    } finally {
      setExportando(false);
    }
  };

  const confirmar = () => {
    if (!aBorrar) return;
    if (aBorrar.pendiente) descartarSerie(aBorrar.id);
    else {
      borrar.mutate(aBorrar.id, {
        onSuccess: () => toast.success('Serie borrada'),
        onError: (error) => toast.error('No se ha podido borrar', { description: error.message }),
      });
    }
    setABorrar(null);
  };

  return (
    <>
      <Cabecera
        titulo="Historial"
        accion={
          guardadas.length > 0 && (
            <Button variant="outline" className="h-10" onClick={exportar} disabled={exportando}>
              {exportando ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}
              Exportar CSV
            </Button>
          )
        }
      />
      {consulta.error && <AvisoError error={consulta.error} reintentar={() => consulta.refetch()} />}
      <AvisoPendientes />

      {consulta.isPending && (
        <div role="status" aria-label="Cargando" className="grid gap-4">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      )}
      {consulta.data && !filas.length && (
        <Card>
          <CardContent>
            <p className="font-medium">Aún no hay series</p>
            <p className="text-muted-foreground mt-1 text-sm">Aparecerán aquí al terminar la primera.</p>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4">
        {grupos.map(([dia, series], i) => {
          // El último día puede seguir en la página siguiente: su total aún no se conoce.
          const completo = !consulta.hasNextPage || i < grupos.length - 1;
          return (
            <Card key={dia} className="gap-2 py-4">
              <CardHeader>
                <CardTitle>
                  <h2>{nombreDia(dia, hoy)}</h2>
                </CardTitle>
                {completo && (
                  <CardAction className="text-muted-foreground text-sm leading-none tabular-nums">
                    {numero(series.reduce((total, s) => total + s.repeticiones, 0))} en total
                  </CardAction>
                )}
              </CardHeader>
              <CardContent>
                <ul>
                  {series.map((serie) => (
                    <FilaSerie
                      key={serie.id}
                      {...serie}
                      accion={
                        <Button
                          variant="ghost"
                          size="icon-lg"
                          className="text-muted-foreground -mr-2.5"
                          onClick={() => setABorrar(serie)}
                          aria-label={`Borrar la serie de las ${horaLocal(new Date(serie.instante))}`}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      }
                    />
                  ))}
                </ul>
              </CardContent>
            </Card>
          );
        })}
        {consulta.hasNextPage && (
          <Button
            variant="outline"
            className="h-11"
            onClick={() => consulta.fetchNextPage()}
            disabled={consulta.isFetchingNextPage}
          >
            {consulta.isFetchingNextPage && <Loader2 className="animate-spin" aria-hidden />}
            Cargar más
          </Button>
        )}
      </div>

      <AlertDialog open={aBorrar !== null} onOpenChange={(abierto) => !abierto && setABorrar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar esta serie?</AlertDialogTitle>
            <AlertDialogDescription>
              {aBorrar &&
                `${nombreDia(aBorrar.dia, hoy)} a las ${horaLocal(new Date(aBorrar.instante))}, ${repeticiones(aBorrar.repeticiones)}. No se puede deshacer.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmar}>
              Borrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
