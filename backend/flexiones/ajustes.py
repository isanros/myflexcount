"""Ajustes que llegan por variables de entorno."""

import os
from datetime import timedelta

RUTA_BD = os.environ.get("FLEX_BD", "flexiones.db")
URL_BD = f"sqlite:///{RUTA_BD}"

# Solo se activa al desarrollar: publica /docs y permite la cookie sin HTTPS.
DESARROLLO = os.environ.get("FLEX_DESARROLLO") == "1"

COOKIE = "flexiones_sesion"
DURACION_SESION = timedelta(days=180)

OBJETIVO_INICIAL = 50
