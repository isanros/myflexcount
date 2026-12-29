# Instalar la app en la Raspberry Pi

Sustituye lo que está en mayúsculas entre `< >`:

- `<EQUIPO>`: el nombre de la Raspberry en Tailscale
- `<RED>`: el nombre de tu red de Tailscale, que acaba en `.ts.net`

La dirección final será `https://<EQUIPO>.<RED>`. Solo funciona en dispositivos conectados a tu Tailscale.

## 1. Antes de empezar

En la Raspberry:

- **Sistema de 64 bits.** `uname -m` tiene que responder `aarch64`.
- **Docker con Compose.** `docker compose version` tiene que responder.
- **Tailscale conectado.** `tailscale status` tiene que listar tus dispositivos.

En la consola de administración de Tailscale, en la sección **DNS**, activa **MagicDNS** y **HTTPS Certificates**.

El certificado deja el nombre del equipo en un registro público de internet. La app no es accesible desde fuera, pero no uses un nombre personal. Se puede cambiar antes en la consola, en la lista de equipos.

En el iPhone, instala la app de Tailscale y entra con la misma cuenta.

## 2. Arrancar la app

```
git clone https://github.com/isanros/myflexcount.git
cd myflexcount
docker compose up -d --build --wait
```

La primera vez tarda varios minutos. Después, crea la contraseña (mínimo 10 caracteres):

```
docker compose exec api python -m flexiones.clave
```

El mismo comando sirve para cambiarla, y cierra la sesión en todos los dispositivos.

Si el puerto 8080 ya está ocupado, elige otro antes de arrancar y úsalo también en el paso 3:

```
echo "FLEX_PUERTO=8090" > .env
```

### Si la Raspberry se queda sin memoria

Construye las imágenes en el PC y envíalas. Docker Desktop ya sabe emular ARM; con Docker instalado directamente en Linux o WSL, actívalo antes con la primera línea:

```
docker run --privileged --rm tonistiigi/binfmt --install arm64
DOCKER_DEFAULT_PLATFORM=linux/arm64 docker compose build
docker save flexiones-web flexiones-api | ssh <USUARIO>@<EQUIPO> docker load
```

Y en la Raspberry, arranca sin construir:

```
docker compose up -d --no-build --wait
```

## 3. Publicarla con HTTPS

Mira primero si la Raspberry ya publica algo con Tailscale:

```
tailscale serve status
```

**Si no hay nada:**

```
sudo tailscale serve --bg 8080
```

**Si ya hay algo en el puerto 443,** no lo pises. Usa otro puerto, y añádelo a la dirección (`https://<EQUIPO>.<RED>:8443`):

```
sudo tailscale serve --bg --https=8443 8080
```

`tailscale serve status` muestra la dirección definitiva. No uses `tailscale funnel`: la publicaría en internet.

## 4. Instalarla en el iPhone o el iPad

1. Con Tailscale conectado y wifi, abre la dirección en **Safari**. La primera carga descarga unos 20 MB.
2. Pulsa **Compartir > Añadir a pantalla de inicio > Añadir**. Según la versión de iOS, Compartir puede estar dentro del menú de tres puntos.
3. Abre la app desde el icono, entra con la contraseña y acepta el permiso de la cámara al entrenar.

Si tenías la versión antigua, bórrala de la pantalla de inicio. Su historial no se traslada.

### Comprobar en el dispositivo

- [ ] Se ve el vídeo con el esqueleto encima y sigue tus movimientos.
- [ ] Haces 10 flexiones de lado, a unos 2 metros, y cuenta 10.
- [ ] Haces 10 flexiones de frente y cuenta 10.
- [ ] Suena un pitido en cada repetición.
- [ ] De pie, doblando los brazos, no cuenta, ni de lado ni de frente.
- [ ] Con los pies fuera de la imagen sigue contando.
- [ ] Si sacas las manos de la imagen, avisa de que no las ve.
- [ ] El contador se lee desde donde haces las flexiones.
- [ ] La pantalla no se apaga en 2 o 3 minutos.
- [ ] Funciona en vertical y en horizontal, y nada queda bajo la muesca.
- [ ] **Cambiar cámara** pasa a la trasera y vuelve.
- [ ] Sales a otra app a mitad de serie, vuelves, y el vídeo y la cuenta siguen.
- [ ] **Terminar serie** la añade al panel, y **Exportar CSV** abre el menú de compartir.
- [ ] En modo avión, cierras la app del todo, la abres y puedes entrenar. Al recuperar la conexión, la serie llega al panel.

## 5. Actualizar

```
cd myflexcount
git pull
docker compose up -d --build --wait
```

La base de datos se conserva y se adapta sola. El iPhone descarga la versión nueva al abrir la app con conexión y se recarga. Si estás entrenando, espera a que salgas de esa pantalla.

## 6. Copias de seguridad

Los datos están en un volumen de Docker. `docker compose down` no los borra; `docker compose down -v` **sí**.

**Hacer una copia** (se puede con la app en marcha):

```
docker compose exec -T api python -m flexiones.copia > flexiones-$(date +%F).db
```

**Restaurarla** sustituye todos los datos actuales:

```
docker compose stop api
docker compose run --rm -T api sh -c 'rm -f /datos/flexiones.db*; cat > /datos/flexiones.db' < flexiones-<FECHA>.db
docker compose up -d --wait
```

**Copia automática cada noche.** Crea la carpeta con `mkdir -p ~/copias` y añade esta línea con `crontab -e`:

```
0 4 * * * cd ~/myflexcount && docker compose exec -T api python -m flexiones.copia > ~/copias/flexiones-$(date +\%u).db
```

Guarda una por día de la semana. Están en la misma tarjeta SD: copia alguna de vez en cuando a otro sitio.

## 7. Ajustar el conteo con un vídeo tuyo

1. Graba con la app Cámara una serie de 10 flexiones, a unos 2 metros, con el móvil en el mismo sitio donde lo usarás.
2. Abre en **Safari** `https://<EQUIPO>.<RED>/entrenar?debug=1`.
3. Elige la grabación en **Cargar vídeo**. No se guarda en el historial.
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

Los cambios hechos en la página se pierden al recargar. Para conservarlos, escríbelos en `CONFIG`, al principio de `frontend/src/motor/counter.js`, y actualiza la app (paso 5).

Mira también los **FPS**. Por debajo de unos 10, las flexiones rápidas pueden perderse.

## 8. Problemas típicos

| Problema | Qué hacer |
|---|---|
| La dirección no abre | Comprueba que Tailscale está conectado en el iPhone. En la Raspberry, mira `tailscale serve status` y `docker compose ps` |
| «Sin conexión con el servidor» | La app funciona, pero la API no responde: `docker compose logs api` |
| «Falta crear la contraseña» | Ejecuta el último comando del paso 2 |
| «Demasiados intentos» | Espera 15 minutos, o reinicia con `docker compose restart api` |
| No hay permiso para la cámara | En Safari, abre los ajustes del sitio web desde la barra de direcciones. En la app instalada, ciérrala del todo y ábrela otra vez |
| La cámara está ocupada | Cierra las videollamadas y otras apps que la usen |
| Sigue la versión antigua | Cierra la app del todo y ábrela con conexión |
| No suena | Quita el modo silencio y sube el volumen |
| Pide que te pongas en plancha cuando ya lo estás | Si el móvil está en horizontal, quita el bloqueo de rotación |
| No carga el modelo | Hace falta conexión la primera vez y un iOS reciente (16.4 o posterior) |

Antes de borrar la app de la pantalla de inicio, ábrela con conexión: las series pendientes de enviar se perderían con ella.
