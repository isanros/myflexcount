// Los días son textos AAAA-MM-DD en hora local. Se suman en UTC para que el cambio de hora
// no se salte ni repita ninguno.

const dos = (n: number) => String(n).padStart(2, '0');

export function diaLocal(fecha = new Date()) {
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}`;
}

export function horaLocal(fecha: Date) {
  return `${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
}

export function sumarDias(dia: string, n: number) {
  const fecha = new Date(`${dia}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + n);
  return fecha.toISOString().slice(0, 10);
}

/** Todos los días entre los dos, incluidos. */
export function rangoDias(desde: string, hasta: string) {
  const dias: string[] = [];
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) dias.push(dia);
  return dias;
}

/** 0 = lunes, 6 = domingo. */
export function diaSemana(dia: string) {
  return (new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7;
}

export function formatearDia(dia: string, opciones: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat('es-ES', { ...opciones, timeZone: 'UTC' }).format(new Date(`${dia}T00:00:00Z`));
}

const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** «Hoy», «Ayer» o «Lunes, 3 de marzo». */
export function nombreDia(dia: string, hoy: string) {
  if (dia === hoy) return 'Hoy';
  if (dia === sumarDias(hoy, -1)) return 'Ayer';
  const otroAnio = dia.slice(0, 4) !== hoy.slice(0, 4);
  return mayuscula(
    formatearDia(dia, { weekday: 'long', day: 'numeric', month: 'long', ...(otroAnio && { year: 'numeric' }) }),
  );
}
