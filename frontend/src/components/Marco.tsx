import { CalendarDays, LayoutDashboard, Play, Settings } from 'lucide-react';
import { NavLink, Outlet } from 'react-router';
import { cn } from 'cn';
import { Marca } from './Marca';

const SECCIONES = [
  { ruta: '/', nombre: 'Panel', Icono: LayoutDashboard },
  { ruta: '/entrenar', nombre: 'Entrenar', Icono: Play },
  { ruta: '/historial', nombre: 'Historial', Icono: CalendarDays },
  { ruta: '/ajustes', nombre: 'Ajustes', Icono: Settings },
];

/** Barra lateral en el ordenador y navegación inferior en el móvil. */
export function Marco() {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="bg-card sticky top-0 hidden h-dvh flex-col gap-6 border-r p-4 md:flex">
        <Marca className="px-2 pt-2" />
        <nav aria-label="Principal" className="grid gap-1">
          {SECCIONES.map(({ ruta, nombre, Icono }) => (
            <NavLink
              key={ruta}
              to={ruta}
              end
              className={({ isActive }) =>
                cn(
                  'text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/50 flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium outline-none focus-visible:ring-[3px]',
                  isActive && 'bg-accent text-foreground',
                )
              }
            >
              <Icono className="size-4" aria-hidden />
              {nombre}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="mx-auto w-full max-w-5xl pt-[calc(var(--arriba)+1.5rem)] pr-[calc(var(--derecha)+1rem)] pb-[calc(var(--abajo)+6rem)] pl-[calc(var(--izquierda)+1rem)] md:px-8 md:py-10">
        <Outlet />
      </main>

      <nav
        aria-label="Principal"
        className="bg-card/95 fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t pr-(--derecha) pb-(--abajo) pl-(--izquierda) backdrop-blur md:hidden"
      >
        {SECCIONES.map(({ ruta, nombre, Icono }) => (
          <NavLink
            key={ruta}
            to={ruta}
            end
            className={({ isActive }) =>
              cn(
                'text-muted-foreground flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-medium',
                isActive && 'text-primary',
              )
            }
          >
            <Icono className="size-5" aria-hidden />
            {nombre}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
