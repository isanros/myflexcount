# Contador de flexiones

App web que cuenta flexiones con la cámara del iPhone o del iPad. La imagen se analiza en el propio dispositivo: no hay servidor y no se envía nada. Tras la primera carga funciona sin conexión.

Para publicarla e instalarla, sigue [DEPLOY.md](DEPLOY.md).

## Uso

1. Apoya el móvil en el suelo, en vertical u horizontal, a unos 2 metros.
2. Pulsa **Empezar** y colócate de lado o de frente. Con los brazos estirados se te tienen que ver la cabeza, los hombros, las manos y la cadera. Los pies dan igual.
3. Haz flexiones. Cada repetición suena y suma.
4. **Terminar serie** guarda la fecha y las repeticiones. **Poner a cero** reinicia la cuenta sin guardar.

Si usas el móvil en horizontal, quita el bloqueo de rotación: si la imagen no gira, la app cree que estás de pie.

El historial se guarda solo en ese dispositivo. Safari y la app instalada tienen historiales separados. El CSV usa punto y coma, para que Excel y Numbers en español lo abran en columnas.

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

Los umbrales están en `CONFIG`, al principio de `counter.js`. Con `?debug=1` en la dirección se ven la vista detectada, las medidas, el estado y los FPS, se cambian los umbrales al momento y se puede analizar un vídeo en lugar de la cámara.

## Archivos

| Archivo | Contenido |
|---|---|
| `index.html`, `style.css` | Interfaz |
| `app.js` | Cámara, dibujo, sonido, historial y depuración |
| `counter.js` | Lógica de conteo, sin DOM |
| `counter.test.js` | Pruebas de la lógica |
| `sw.js` | Uso sin conexión y actualizaciones |
| `vendor/` | MediaPipe Tasks Vision 1.5.0 (licencia Apache 2.0) |
| `models/` | Pose Landmarker lite, float16, versión 1 |
| `.nojekyll` | Hace que GitHub Pages publique los archivos tal cual |
| `.gitignore` | Evita publicar por error los vídeos de prueba |

## Desarrollo

Pruebas (Node 22.7 o posterior):

```
node --test
```

Servidor local desde la carpeta superior, para imitar la ruta de GitHub Pages:

```
cd ..
python3 -m http.server 8000
```

La app queda en `http://localhost:8000/<CARPETA>/`. En el ordenador la cámara funciona con `localhost`. En el iPhone hace falta `https://`, así que allí se prueba ya publicada.

## Privacidad

MediaPipe 1.5.0 intenta enviar estadísticas de uso a Google (`odml.pa.googleapis.com`) y no ofrece una opción para desactivarlo. La política de seguridad de `index.html` (`connect-src 'self'`) bloquea ese envío y cualquier otro a un servidor externo. No la quites.

## Procedencia de los archivos incluidos

- Librería: paquete de npm `@mediapipe/tasks-vision` 1.5.0, sin modificar.
- Modelo: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`
- SHA-256 del modelo: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`

Si el modelo lite se queda corto, hay una versión `full`, más precisa y más lenta. Guárdala en `models/` con otro nombre y cambia la ruta en `app.js` (`MODELO`) y en `sw.js` (`PESADOS`).
