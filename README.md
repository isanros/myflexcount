# Flexiones

App web que cuenta flexiones con la cámara del iPhone o del iPad y guarda tu progreso en tu propio servidor.

- **Entrenar:** la cámara cuenta sola, con un pitido por repetición. La imagen se analiza en el móvil y nunca sale de él.
- **Panel:** progreso de hoy, racha, totales, flexiones por día y calendario del último año.
- **Sin conexión:** si el servidor no responde, la serie se guarda en el móvil y se envía después.

Para instalarla en una Raspberry Pi, sigue [DEPLOY.md](DEPLOY.md).

## Uso

1. Apoya el móvil en el suelo, en vertical u horizontal, a unos 2 metros.
2. Abre **Entrenar**, pulsa **Empezar** y colócate de lado o de frente. Con los brazos estirados se te tienen que ver la cabeza, los hombros, las manos y la cadera. Los pies dan igual.
3. Haz flexiones. Cada repetición suena y suma.
4. **Terminar serie** la guarda. **Poner a cero** reinicia la cuenta sin guardar. Si sales de la pantalla a mitad, también se guarda.

Si usas el móvil en horizontal, quita el bloqueo de rotación: si la imagen no gira, la app cree que estás de pie.

El objetivo diario se cambia en **Ajustes** y vale desde ese día. La racha son los días seguidos cumpliéndolo: el día en curso suma cuando lo cumples, pero no la rompe mientras no acabe.

## Cómo cuenta

Suma una repetición al pasar de ABAJO a ARRIBA. Reconoce sola si estás de lado o de frente, por lo separados que se ven los hombros, y en cada caso usa una medida distinta. De lado es más precisa.

**De lado** usa el brazo que mejor se ve:

| Medida | Condición |
|---|---|
| Codo (hombro-codo-muñeca) | ABAJO por debajo de 90°, ARRIBA por encima de 120° |
| Subida del hombro | Al menos 0,15 veces el largo del torso. Así no cuenta un brazo mal detectado |
| Línea hombro-cadera | A menos de 35° de la horizontal |
| Cuerpo (hombro-cadera-tobillo) | Más de 150°, solo si el tobillo se ve con claridad |

**De frente** el ángulo del codo engaña, así que mide la altura de los hombros sobre las manos, en anchos de hombros:

| Medida | Condición |
|---|---|
| Altura | ABAJO por debajo de 0,6, ARRIBA por encima de 1 |
| Subida del hombro | Al menos 0,4, y más que el movimiento de la mano. Así no cuenta a alguien de pie doblando los brazos |

De frente no comprueba si el cuerpo está recto.

Evita colocarte en diagonal: las dos medidas pierden precisión y puede dejar repeticiones sin contar.

Un fotograma sin puntos o con mala postura nunca suma. A los 0,4 segundos avisa. Si solo te ha perdido de vista, conserva la repetición en curso hasta 2 segundos; si la postura es incorrecta, la anula y hay que volver a bajar.

Si el hombro llega al borde superior de la imagen, avisa con «Aleja el móvil», pero sigue contando.

Si empiezas tumbado con los codos doblados y subes a la plancha, esa subida también cuenta.

Los umbrales están en `CONFIG`, al principio de `frontend/src/motor/counter.js`. En `/entrenar?debug=1` se ven la vista detectada, las medidas, el estado y los FPS, se cambian los umbrales al momento y se puede analizar un vídeo en lugar de la cámara.

## Estructura

```
iPhone ──HTTPS (Tailscale)──> web: Nginx, sirve la app y pasa /api
                              api: FastAPI + SQLite
```

| Carpeta | Contenido |
|---|---|
| `frontend/src/motor/` | Cámara, detección, dibujo y sonido, sin React. `counter.js` es la lógica de conteo |
| `frontend/src/datos/` | Series pendientes de enviar, fechas, calendario y CSV |
| `frontend/src/api/` | Llamadas al servidor. `esquema.ts` se genera solo |
| `frontend/src/pantallas/`, `components/` | Interfaz, con React y shadcn/ui |
| `frontend/public/` | Modelo y WASM de MediaPipe, iconos |
| `backend/flexiones/` | API |
| `backend/migraciones/` | Cambios de la base de datos (Alembic). Se aplican al arrancar |

## Desarrollo

Hacen falta Node 24 y [uv](https://docs.astral.sh/uv/).

```
# Terminal 1
cd backend
uv run alembic upgrade head
uv run python -m flexiones.clave
FLEX_DESARROLLO=1 uv run uvicorn flexiones.principal:app --reload

# Terminal 2
cd frontend
npm ci
npm run dev
```

La app queda en `http://localhost:5173` y la documentación de la API en `http://localhost:8000/api/docs`.

Pruebas:

```
cd backend && uv run pytest
cd frontend && npm test
```

**Si cambias la API,** actualiza los tipos del front:

```
cd backend && uv run python -m flexiones.esquema_openapi
cd ../frontend && npm run tipos
```

**Si cambias las tablas,** crea la migración y revísala antes de guardarla:

```
cd backend && uv run alembic revision --autogenerate -m "Descripción"
```

**Si cambias la versión de MediaPipe o el modelo,** usa una carpeta o un nombre de archivo nuevos y actualiza las rutas de `frontend/src/motor/detector.ts`. Con el mismo nombre, el iPhone seguiría usando el antiguo. La librería de npm y el WASM tienen que ser de la misma versión.

## Privacidad

Al servidor solo llegan la fecha y las repeticiones de cada serie.

MediaPipe 1.5.0 intenta enviar estadísticas de uso a Google (`odml.pa.googleapis.com`) y no ofrece una opción para desactivarlo. La política de seguridad de `frontend/nginx.conf` (`connect-src 'self'`) bloquea ese envío y cualquier otro a un servidor externo. No la quites. Con `npm run dev` no se aplica.

## Procedencia de los archivos incluidos

- WASM: paquete de npm `@mediapipe/tasks-vision` 1.5.0, sin modificar (licencia Apache 2.0).
- Modelo: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`
- SHA-256 del modelo: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`
