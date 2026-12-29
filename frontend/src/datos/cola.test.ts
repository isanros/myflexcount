import { beforeEach, expect, test, vi } from 'vitest';
import { api, ErrorApi } from '@/api/cliente';
import { anadirSerie, descartarSerie, enviarPendientes, pendientes } from './cola';

let guardar = vi.spyOn(api, 'guardarSerie');

beforeEach(() => {
  vi.restoreAllMocks();
  guardar = vi.spyOn(api, 'guardarSerie');
  for (const { id } of pendientes()) descartarSerie(id);
});

test('envía y vacía la cola', async () => {
  guardar.mockResolvedValue({} as never);
  const serie = anadirSerie(12);
  anadirSerie(8);
  expect(JSON.parse(localStorage.getItem('flexiones:pendientes')!)).toHaveLength(2);
  expect(await enviarPendientes()).toBe(2);
  expect(guardar.mock.calls[0]).toEqual([serie.id, expect.objectContaining({ repeticiones: 12 })]);
  expect(pendientes()).toEqual([]);
});

test.each([0, 401, 502])('con un error %i no se pierde nada', async (estado) => {
  guardar.mockRejectedValue(new ErrorApi(estado, ''));
  anadirSerie(12);
  anadirSerie(8);
  expect(await enviarPendientes()).toBe(0);
  expect(guardar).toHaveBeenCalledTimes(1);
  expect(pendientes()).toHaveLength(2);
});

test('una serie rechazada no bloquea a las demás', async () => {
  guardar.mockRejectedValueOnce(new ErrorApi(422, '')).mockResolvedValue({} as never);
  const mala = anadirSerie(12);
  anadirSerie(8);
  expect(await enviarPendientes()).toBe(1);
  expect(pendientes()).toEqual([mala]);
});

test('dos envíos a la vez son uno solo, y no se pierde la serie que llega mientras', async () => {
  let responder = () => {};
  guardar.mockImplementationOnce(() => new Promise((ok) => (responder = () => ok({} as never))));
  anadirSerie(12);
  const envios = [enviarPendientes(), enviarPendientes()];
  const nueva = anadirSerie(8);
  responder();
  await Promise.all(envios);
  expect(guardar).toHaveBeenCalledTimes(1);
  expect(pendientes()).toEqual([nueva]);
});

test('sin espacio en el navegador, la serie sigue en memoria', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('lleno', 'QuotaExceededError');
  });
  const serie = anadirSerie(12);
  expect(pendientes()).toEqual([serie]);
  guardar.mockResolvedValue({} as never);
  expect(await enviarPendientes()).toBe(1);
  expect(pendientes()).toEqual([]);
});
