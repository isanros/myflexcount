import { Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ErrorApi } from '@/api/cliente';
import { useEntrar } from '@/api/consultas';
import { Marca } from '@/components/Marca';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function textoError(error: Error) {
  if (!(error instanceof ErrorApi)) return error.message;
  if (error.sinServidor) return 'No hay conexión con el servidor. Comprueba que Tailscale está conectado.';
  if (error.estado === 429) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  return error.message;
}

export function Entrar({ sinServidor }: { sinServidor: boolean }) {
  const [clave, setClave] = useState('');
  const entrar = useEntrar();
  const error = entrar.error ?? (sinServidor && entrar.isIdle ? new ErrorApi(0, '') : null);

  const enviar = (evento: FormEvent) => {
    evento.preventDefault();
    entrar.mutate(clave);
  };

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="w-full max-w-sm">
        <Marca className="mb-6 justify-center text-lg" />
        <Card>
          <CardHeader>
            <CardTitle>
              <h1>Entrar</h1>
            </CardTitle>
            <CardDescription>Este dispositivo recordará la sesión.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={enviar} className="grid gap-4">
              {/* Para que el llavero del iPhone guarde la contraseña con un nombre. */}
              <input type="text" name="username" autoComplete="username" value="flexiones" readOnly hidden />
              <div className="grid gap-2">
                <Label htmlFor="clave">Contraseña</Label>
                <Input
                  id="clave"
                  type="password"
                  autoComplete="current-password"
                  required
                  className="h-11 text-base"
                  value={clave}
                  onChange={(evento) => setClave(evento.target.value)}
                  aria-invalid={entrar.isError}
                  aria-describedby={error ? 'error-clave' : undefined}
                />
              </div>
              {error && (
                <p id="error-clave" role="alert" className="text-destructive text-sm">
                  {textoError(error)}
                </p>
              )}
              <Button type="submit" className="h-11" disabled={entrar.isPending}>
                {entrar.isPending && <Loader2 className="animate-spin" aria-hidden />}
                Entrar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
