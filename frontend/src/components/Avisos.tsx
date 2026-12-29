import { CloudOff, CloudUpload } from 'lucide-react';
import { ErrorApi } from '@/api/cliente';
import { usePendientes } from '@/api/consultas';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function AvisoError({ error, reintentar }: { error: Error; reintentar: () => void }) {
  const sinServidor = error instanceof ErrorApi && error.sinServidor;
  return (
    <Alert className="mb-4">
      <CloudOff />
      <AlertTitle>{sinServidor ? 'Sin conexión con el servidor' : 'No se han podido cargar los datos'}</AlertTitle>
      <AlertDescription>
        <p>
          {sinServidor
            ? 'Comprueba que Tailscale está conectado. Puedes entrenar igualmente: las series se enviarán después.'
            : error.message}
        </p>
        <Button variant="outline" size="sm" className="mt-2" onClick={reintentar}>
          Reintentar
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function AvisoPendientes() {
  const cuantas = usePendientes().length;
  if (!cuantas) return null;
  return (
    <p role="status" className="text-muted-foreground mb-4 flex items-center gap-2 text-sm">
      <CloudUpload className="size-4 shrink-0" aria-hidden />
      {cuantas === 1
        ? '1 serie guardada en este dispositivo, pendiente de enviar.'
        : `${cuantas} series guardadas en este dispositivo, pendientes de enviar.`}
    </p>
  );
}
