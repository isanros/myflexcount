import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { esConocido, sincronizar, useUsuario } from '@/api/consultas';
import { Toaster } from '@/components/ui/sonner';
import { Marco } from '@/components/Marco';
import { Ajustes } from '@/pantallas/Ajustes';
import { Entrar } from '@/pantallas/Entrar';
import { Entrenar } from '@/pantallas/Entrenar';
import { Historial } from '@/pantallas/Historial';
import { Panel } from '@/pantallas/Panel';

export function App() {
  const usuario = useUsuario();
  const dentro = Boolean(usuario.data);

  // Series pendientes: al entrar, al recuperar la red, al volver a la app y cada minuto.
  useEffect(() => {
    if (!dentro) return;
    const enviar = () => {
      if (!document.hidden) void sincronizar();
    };
    enviar();
    const reloj = setInterval(enviar, 60_000);
    window.addEventListener('online', enviar);
    document.addEventListener('visibilitychange', enviar);
    return () => {
      clearInterval(reloj);
      window.removeEventListener('online', enviar);
      document.removeEventListener('visibilitychange', enviar);
    };
  }, [dentro]);

  // Mientras no se sabe si la sesión vale, un dispositivo conocido entra directamente.
  if (!dentro && !(usuario.data === undefined && esConocido())) {
    if (usuario.isPending) return null;
    return <Entrar sinServidor={usuario.isError} />;
  }

  return (
    <>
      <Routes>
        <Route element={<Marco />}>
          <Route index element={<Panel />} />
          <Route path="historial" element={<Historial />} />
          <Route path="ajustes" element={<Ajustes />} />
        </Route>
        <Route path="entrenar" element={<Entrenar />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster position="top-center" />
    </>
  );
}
