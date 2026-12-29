"""Escribe una copia de la base de datos en la salida: python -m flexiones.copia > copia.db

Copiar el archivo a mano con la API en marcha puede dejar fuera los últimos cambios.
"""

import sqlite3
import sys
from contextlib import closing

from .ajustes import RUTA_BD


def copiar(ruta: str) -> bytes:
    with (
        closing(sqlite3.connect(f"file:{ruta}?mode=ro", uri=True)) as origen,
        closing(sqlite3.connect(":memory:")) as destino,
    ):
        origen.backup(destino)
        return destino.serialize()


if __name__ == "__main__":
    if sys.stdout.isatty():
        sys.exit("Falta el destino: python -m flexiones.copia > copia.db")
    sys.stdout.buffer.write(copiar(RUTA_BD))
