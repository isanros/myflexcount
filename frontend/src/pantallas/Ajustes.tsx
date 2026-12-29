import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { useCambiarObjetivo, useResumen, useSalir } from '@/api/consultas';
import { AvisoError, AvisoPendientes } from '@/components/Avisos';
import { Cabecera } from '@/components/Cabecera';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { flexiones } from '@/datos/textos';
import { useHoy } from '@/hooks/usar-hoy';
import { useTema, type Tema } from '@/hooks/usar-tema';

function FormularioObjetivo({ actual, hoy }: { actual: number; hoy: string }) {
  const [valor, setValor] = useState(String(actual));
  const cambiar = useCambiarObjetivo();

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    cambiar.mutate(
      { repeticiones: Number(valor), desde: hoy },
      {
        onSuccess: ({ repeticiones }) => toast.success(`Objetivo: ${flexiones(repeticiones)} al día`),
        onError: (error) => toast.error('No se ha podido cambiar', { description: error.message }),
      },
    );
  };

  return (
    <form onSubmit={enviar} className="flex items-end gap-2">
      <div className="grid gap-2">
        <Label htmlFor="objetivo">Flexiones al día</Label>
        <Input
          id="objetivo"
          type="number"
          inputMode="numeric"
          min={1}
          max={10000}
          step={1}
          required
          className="h-11 w-32 text-base tabular-nums"
          value={valor}
          onChange={(evento) => setValor(evento.target.value)}
        />
      </div>
      <Button type="submit" className="h-11" disabled={cambiar.isPending || Number(valor) === actual}>
        {cambiar.isPending && <Loader2 className="animate-spin" aria-hidden />}
        Guardar
      </Button>
    </form>
  );
}

export function Ajustes() {
  const hoy = useHoy();
  const resumen = useResumen(hoy);
  const [tema, cambiarTema] = useTema();
  const salir = useSalir();

  return (
    <>
      <Cabecera titulo="Ajustes" />
      {resumen.error && <AvisoError error={resumen.error} reintentar={() => resumen.refetch()} />}
      <AvisoPendientes />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Objetivo diario</h2>
            </CardTitle>
            <CardDescription>Se aplica desde hoy. Los días anteriores conservan el que tenían.</CardDescription>
          </CardHeader>
          <CardContent>
            {resumen.data ? (
              <FormularioObjetivo key={resumen.data.objetivo} actual={resumen.data.objetivo} hoy={hoy} />
            ) : resumen.isPending ? (
              <Skeleton className="h-11 w-56" />
            ) : (
              <p className="text-muted-foreground text-sm">Se puede cambiar cuando haya conexión.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Aspecto</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ToggleGroup
              type="single"
              variant="outline"
              value={tema}
              onValueChange={(valor) => valor && cambiarTema(valor as Tema)}
              aria-label="Aspecto"
            >
              <ToggleGroupItem value="sistema" className="h-11 px-4">
                Sistema
              </ToggleGroupItem>
              <ToggleGroupItem value="claro" className="h-11 px-4">
                Claro
              </ToggleGroupItem>
              <ToggleGroupItem value="oscuro" className="h-11 px-4">
                Oscuro
              </ToggleGroupItem>
            </ToggleGroup>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Sesión</h2>
            </CardTitle>
            <CardDescription>Las series pendientes de enviar se conservan al salir.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              className="h-11"
              disabled={salir.isPending}
              onClick={() =>
                salir.mutate(undefined, {
                  onError: (error) => toast.error('No se ha podido cerrar la sesión', { description: error.message }),
                })
              }
            >
              Cerrar sesión
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
