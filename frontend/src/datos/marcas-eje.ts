/** Marcas del eje en números redondos, de 0 hasta cubrir el máximo, con 3 a 5 tramos. */
export function marcasEje(maximo: number) {
  const potencia = 10 ** Math.floor(Math.log10(maximo / 4));
  const paso = [1, 2, 2.5, 5, 10]
    .map((n) => n * potencia)
    .find((n) => Number.isInteger(n) && maximo / n <= 5);
  const tramo = paso ?? 1;
  return Array.from({ length: Math.ceil(maximo / tramo) + 1 }, (_, i) => i * tramo);
}
