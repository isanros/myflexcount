import { Check, Loader2, Play, RotateCcw, SwitchCamera, TriangleAlert, X } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router';
import { cn } from 'cn';
import { sincronizar, usePendientes, useResumen } from '@/api/consultas';
import { marcarOcupada } from '@/actualizacion';
import { Depuracion } from '@/components/Depuracion';
import { Button } from '@/components/ui/button';
import { anadirSerie } from '@/datos/cola';
import { numero, repeticiones } from '@/datos/textos';
import { useHoy } from '@/hooks/usar-hoy';
import { useSesionEntreno } from '@/hooks/usar-sesion-entreno';
import type { EstadoSesion } from '@/motor/sesion';
import './entrenar.css';

const PASOS = [
  'Apoya el móvil en el suelo, a unos 2 metros.',
  'Colócate de lado o de frente.',
  'Con los brazos estirados se te tienen que ver la cabeza, los hombros, las manos y la cadera. Los pies dan igual.',
];

function guardarSerie(cuantas: number) {
  anadirSerie(cuantas);
  void sincronizar();
}

function Resultado({ terminada, guardada }: { terminada: number; guardada: boolean }) {
  const pendientes = usePendientes().length;
  if (terminada < 1) return <p className="text-muted-foreground">Serie sin repeticiones: no se ha guardado.</p>;
  if (!guardada) return <p>Vídeo de prueba: {repeticiones(terminada)}. No se guarda en el historial.</p>;
  return (
    <div>
      <p className="text-primary flex items-center gap-2 font-medium">
        <Check className="size-5" aria-hidden />
        Serie guardada
      </p>
      <p className="mt-2 flex items-baseline gap-2">
        <span className="text-6xl font-semibold tracking-tighter tabular-nums">{numero(terminada)}</span>
        <span className="text-muted-foreground text-lg">{terminada === 1 ? 'repetición' : 'repeticiones'}</span>
      </p>
      {pendientes > 0 && (
        <p className="text-muted-foreground mt-2 text-sm">
          Está en este dispositivo. Se enviará al servidor en cuanto haya conexión.
        </p>
      )}
    </div>
  );
}

interface PreparacionProps {
  estado: EstadoSesion | null;
  progreso: string | null;
  empezar: () => void;
}

function Preparacion({ estado, progreso, empezar }: PreparacionProps) {
  const abriendo = estado?.fase === 'abriendo';
  const terminada = estado?.terminada ?? null;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col pt-[calc(var(--arriba)+1rem)] pr-[calc(var(--derecha)+1.25rem)] pb-[calc(var(--abajo)+1.25rem)] pl-[calc(var(--izquierda)+1.25rem)]">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Entrenar</h1>
        <Button asChild variant="ghost" size="icon-lg" aria-label="Cerrar">
          <Link to="/">
            <X aria-hidden />
          </Link>
        </Button>
      </div>

      <div className="my-auto grid gap-8 py-8">
        {estado?.error && (
          <div role="alert" className="border-destructive/40 bg-destructive/10 flex gap-3 rounded-lg border p-4 text-sm">
            <TriangleAlert className="text-destructive mt-0.5 size-4 shrink-0" aria-hidden />
            <p className="whitespace-pre-line">{estado.error}</p>
          </div>
        )}
        {terminada !== null ? (
          <div role="status">
            <Resultado terminada={terminada} guardada={Boolean(estado?.guardada)} />
          </div>
        ) : (
          <ol className="grid gap-5">
            {PASOS.map((paso, i) => (
              <li key={paso} className="flex gap-4">
                <span className="bg-secondary grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium">
                  {i + 1}
                </span>
                <span className="pt-0.5">{paso}</span>
              </li>
            ))}
          </ol>
        )}
        {progreso && <p className="text-muted-foreground text-sm tabular-nums">{progreso}</p>}
      </div>

      <div className="grid gap-2">
        <Button className="h-14 text-lg" onClick={empezar} disabled={abriendo || !estado}>
          {abriendo ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Play className="size-5" aria-hidden />}
          {abriendo ? 'Abriendo la cámara…' : terminada !== null ? 'Otra serie' : 'Empezar'}
        </Button>
        {terminada !== null && (
          <Button asChild variant="outline" className="h-12 text-base">
            <Link to="/">Volver al panel</Link>
          </Button>
        )}
      </div>
    </main>
  );
}

export function Entrenar() {
  const [parametros] = useSearchParams();
  const depurar = parametros.get('debug') === '1';
  const { video, lienzo, sesion, estado } = useSesionEntreno(guardarSerie, depurar);

  const hoy = useHoy();
  const resumen = useResumen(hoy).data;
  const pendientes = usePendientes();
  const activa = estado?.fase === 'activa';
  const cuenta = estado?.repeticiones ?? 0;

  let progreso: string | null = null;
  if (resumen) {
    const enCola = pendientes.filter((s) => s.dia === hoy).reduce((total, s) => total + s.repeticiones, 0);
    const enCurso = estado?.modo === 'video' ? 0 : cuenta;
    progreso = `Hoy: ${numero(resumen.hoy + enCola + enCurso)} de ${numero(resumen.objetivo)}`;
  }

  useEffect(() => {
    marcarOcupada(true);
    return () => marcarOcupada(false);
  }, []);

  return (
    <div className="dark bg-background text-foreground fixed inset-0 overflow-y-auto">
      {!activa && <Preparacion estado={estado} progreso={progreso} empezar={() => void sesion?.empezar()} />}

      <main className="ejercicio" hidden={!activa}>
        <div className={cn('escena', estado?.espejo && 'espejo')}>
          <video ref={video} playsInline muted />
          <canvas ref={lienzo} />
          <p className="aviso" role="status" hidden={!estado?.aviso}>
            {estado?.aviso}
          </p>
        </div>
        <div className="marcador">
          <output className={cn('contador', cuenta > 99 && 'tres-cifras')} aria-label="Repeticiones">
            {cuenta}
          </output>
        </div>
        <div className="controles grid grid-cols-2 gap-2">
          {progreso && (
            <p className="text-muted-foreground col-span-2 text-center text-sm tabular-nums">{progreso}</p>
          )}
          <Button className="col-span-2 h-14 text-lg" onClick={() => sesion?.terminar()}>
            Terminar serie
          </Button>
          <Button
            variant="secondary"
            className={cn('h-12', estado?.modo !== 'camara' && 'col-span-2')}
            onClick={() => sesion?.ponerACero()}
          >
            <RotateCcw aria-hidden />
            Poner a cero
          </Button>
          {estado?.modo === 'camara' && (
            <Button
              variant="secondary"
              className="h-12"
              disabled={estado.cambiandoCamara}
              onClick={() => void sesion?.cambiarCamara()}
            >
              <SwitchCamera aria-hidden />
              Cambiar cámara
            </Button>
          )}
        </div>
      </main>

      {depurar && <Depuracion sesion={sesion} datos={estado?.depuracion ?? null} />}
    </div>
  );
}
