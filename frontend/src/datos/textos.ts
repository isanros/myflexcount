const entero = new Intl.NumberFormat('es-ES');

export const numero = (n: number) => entero.format(n);
export const flexiones = (n: number) => `${numero(n)} ${n === 1 ? 'flexión' : 'flexiones'}`;
export const repeticiones = (n: number) => `${numero(n)} ${n === 1 ? 'repetición' : 'repeticiones'}`;
export const series = (n: number) => `${numero(n)} ${n === 1 ? 'serie' : 'series'}`;
export const dias = (n: number) => (n === 1 ? 'día' : 'días');
