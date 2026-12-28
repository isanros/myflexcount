# Publicar e instalar la app

Sustituye lo que está en mayúsculas entre `< >`:

- `<USUARIO>`: tu usuario de GitHub
- `<REPO>`: el nombre del repositorio, por ejemplo `flexiones`
- `<CARPETA>`: la carpeta del proyecto en tu ordenador

La dirección final será `https://<USUARIO>.github.io/<REPO>/`.

## 1. Crear el repositorio y subir el código

1. Entra en <https://github.com/new>.
2. Escribe `<REPO>` como nombre y elige **Public**. Con una cuenta gratuita, Pages solo funciona en repositorios públicos.
3. No marques README, .gitignore ni licencia: el repositorio tiene que estar vacío.
4. Pulsa **Create repository**.

Después, en la terminal:

```
cd <CARPETA>
git init -b main
git add .
git status
git commit -m "Primera versión"
git remote add origin https://github.com/<USUARIO>/<REPO>.git
git push -u origin main
```

En `git status` tienen que aparecer `.nojekyll`, `vendor/` y `models/`, y ningún vídeo tuyo: el repositorio es público. `.gitignore` ya excluye los `.mov` y `.mp4`. Se suben unos 21 MB.

Si `git push` pide contraseña, GitHub no acepta la de tu cuenta. Usa un token personal, o ejecuta antes `gh auth login` si tienes GitHub CLI.

El correo de tus commits será público. Si no quieres mostrar el tuyo, antes del commit pon el que te da GitHub en **Settings > Emails**:

```
git config user.email "<CORREO_NOREPLY_DE_GITHUB>"
```

## 2. Activar GitHub Pages

1. En el repositorio, abre **Settings > Pages**.
2. En **Source**, elige **Deploy from a branch**.
3. En **Branch**, elige `main` y `/ (root)`, y pulsa **Save**.

Está publicada cuando se cumplen las dos cosas:

- En la pestaña **Actions**, la ejecución `pages build and deployment` tiene la marca verde.
- Este comando responde `200`:

```
curl -s -o /dev/null -w "%{http_code}\n" https://<USUARIO>.github.io/<REPO>/
```

La primera vez puede tardar unos minutos.

## 3. Instalarla en el iPhone o el iPad

1. Abre `https://<USUARIO>.github.io/<REPO>/` en **Safari**, con wifi. La primera carga descarga unos 20 MB.
2. Pulsa **Empezar** y acepta el permiso de la cámara.
3. Pulsa **Terminar serie** para volver al inicio.
4. Pulsa **Compartir > Añadir a pantalla de inicio > Añadir**. Según la versión de iOS, Compartir puede estar dentro del menú de tres puntos.
5. Abre la app desde el icono, todavía con conexión, y pulsa **Empezar**. Volverá a pedir el permiso de la cámara, porque la app instalada va aparte de Safari.

El historial de Safari y el de la app instalada son independientes. Usa siempre la instalada.

## 4. Primera prueba

### Comprobar en el dispositivo

- [ ] Se ve el vídeo con el esqueleto encima y sigue tus movimientos.
- [ ] Haces 10 flexiones de lado, a unos 2 metros, y cuenta 10.
- [ ] Haces 10 flexiones de frente y cuenta 10.
- [ ] Suena un pitido en cada repetición.
- [ ] De pie, doblando los brazos, no cuenta, ni de lado ni de frente.
- [ ] Con los pies fuera de la imagen sigue contando.
- [ ] Si sacas las manos de la imagen, avisa de que no las ve.
- [ ] Con los brazos estirados no sale «Aleja el móvil».
- [ ] El contador se lee desde donde haces las flexiones.
- [ ] La pantalla no se apaga en 2 o 3 minutos.
- [ ] Funciona en vertical y en horizontal, y nada queda bajo la muesca.
- [ ] **Cambiar cámara** pasa a la trasera y vuelve.
- [ ] Sales a otra app a mitad de serie, vuelves, y el vídeo y la cuenta siguen.
- [ ] **Terminar serie** la añade al historial, y **Exportar CSV** abre el menú de compartir.
- [ ] En modo avión, cierras la app del todo, la abres y sigue funcionando.

### Ajustar los umbrales con un vídeo tuyo

1. Graba con la app Cámara una serie de 10 flexiones, a unos 2 metros, con el móvil en el mismo sitio donde lo usarás. Si vas a usarla de lado y de frente, haz un vídeo de cada.
2. Abre en **Safari** (no en la app instalada) `https://<USUARIO>.github.io/<REPO>/?debug=1`.
3. Pulsa el selector de **Cargar vídeo** y elige la grabación.
4. Observa la línea `vista`, los valores de `codo` (de lado) o `altura` (de frente) arriba y abajo, y la línea `problema`.
5. Abre **Umbrales**, cambia un valor y pulsa **Poner a cero**: el vídeo se repite desde el principio.

| Qué ocurre | Qué cambiar |
|---|---|
| De lado: el estado no llega a ABAJO | Sube `Lado: codo abajo`, de 5 en 5 (95, 100…) |
| De lado: el estado se queda en ABAJO | Aleja el móvil. Si sigue, baja `Lado: codo arriba` (115, 110) |
| De lado: `codo` supera 120° y el estado sigue en ABAJO | Baja `Lado: subida mín.` (0,1) |
| De lado: cuenta medias repeticiones | Sube `Lado: codo arriba` (125, 130…) o baja `Lado: codo abajo` |
| De frente: el estado no llega a ABAJO | Sube `Frente: altura abajo` (0,7) |
| De frente: el estado se queda en ABAJO | Baja `Frente: altura arriba` (0,95, 0,9) |
| De frente: llega a ARRIBA pero no suma | Baja `Frente: subida mín.` (0,3) |
| `vista` no coincide con tu posición | Mira la `separación`: de frente tiene que superar `Separación para frente`, y de lado quedar por debajo |
| `CUERPO_DOBLADO` con el cuerpo recto | Sube `Visibilidad para usar tobillo` (0,9) o baja `Lado: cuerpo recto mín.` (145, 140…) |
| `NO_HORIZONTAL` estando en plancha | Nivela el móvil. Si sigue, sube `Lado: inclinación máx.` |
| `PUNTOS_PERDIDOS` a menudo | Mejora la luz y el encuadre. Si sigue, baja `Visibilidad mín.` a 0,4 |
| No cuenta las flexiones rápidas | Baja `Suavizado` (40, 20…) |

Los cambios hechos en la página se pierden al recargar. Para conservarlos, escríbelos en `CONFIG`, al principio de `counter.js`, y publica (paso 5).

Mira también los **FPS**. Por debajo de unos 10, las flexiones rápidas pueden perderse.

## 5. Publicar cambios

1. Haz los cambios.
2. En `sw.js`, sube el número de la segunda línea. **Hazlo en cada publicación**: sin ese cambio, el iPhone se queda con la versión antigua.

   ```
   const VERSION = '3';
   ```

3. Prueba y sube:

   ```
   node --test
   git add .
   git commit -m "<DESCRIPCIÓN_DEL_CAMBIO>"
   git push
   ```

4. Espera a la marca verde en **Actions** y comprueba que el número es el nuevo:

   ```
   curl -s https://<USUARIO>.github.io/<REPO>/sw.js | grep VERSION
   ```

5. Abre la app en el iPhone con conexión y espera unos segundos en la pantalla de inicio. Descarga la versión nueva y se recarga sola. Si hay una serie en marcha, espera a que la termines.

Dos casos especiales en `sw.js`:

- Si añades, quitas o renombras un archivo de la app, actualiza la lista `APP`. Si un archivo de la lista no existe, la versión nueva no se instala.
- Si cambias la librería o el modelo, usa una carpeta o un nombre de archivo nuevos y actualiza la ruta en `PESADOS` y en `app.js`. Con el mismo nombre, el iPhone seguiría usando el antiguo.

## 6. Problemas típicos

### 404

- **En toda la página:** Pages no está activado, no ha terminado de publicar o la dirección no es exacta. Las mayúsculas del nombre del repositorio cuentan.
- **Solo en algún archivo:** compara el nombre con el del repositorio, mayúsculas incluidas. Comprueba que `vendor/` y `models/` se subieron:

  ```
  git ls-files vendor models
  ```

- **En `vendor/`:** comprueba que `.nojekyll` está en el repositorio con `git ls-files .nojekyll`.

### Cámara bloqueada

- La dirección tiene que empezar por `https://`.
- **En Safari:** abre el menú de la página en la barra de direcciones, entra en los ajustes del sitio web y pon Cámara en **Permitir**. Recarga.
- **En los ajustes de iOS:** busca Safari y revisa que Cámara no esté en **Denegar**.
- **En la app instalada:** ciérrala del todo y ábrela otra vez. Si no vuelve a preguntar, exporta el CSV, bórrala de la pantalla de inicio y añádela de nuevo. Al borrarla se pierde su historial.
- Si el mensaje dice que la cámara está ocupada, cierra las videollamadas y otras apps que la usen.

### Sigue saliendo la versión antigua

1. Comprueba con el `curl` del paso 5 que GitHub ya sirve el `VERSION` nuevo. Puede tardar hasta 10 minutos.
2. Cierra la app del todo, ábrela con conexión y espera unos segundos en la pantalla de inicio.
3. Si sigue igual, revisa que todos los archivos de las listas `APP` y `PESADOS` existen.
4. Como último recurso, exporta el CSV, borra la app de la pantalla de inicio y vuelve a añadirla. Pierdes el historial.

### Otros

- **No suena:** quita el modo silencio y sube el volumen.
- **La pantalla se apaga:** en algunas versiones antiguas de iOS, las apps instaladas no pueden mantenerla encendida. Actualiza iOS o alarga el bloqueo automático en **Ajustes > Pantalla y brillo**.
- **Pide que te pongas en plancha cuando ya lo estás:** si el móvil está en horizontal, quita el bloqueo de rotación.
- **No carga el modelo:** hace falta conexión la primera vez y un iOS reciente (16.4 o posterior).
