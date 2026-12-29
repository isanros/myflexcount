import os
import subprocess
import sys
from pathlib import Path

from flexiones.esquema_openapi import RUTA, generar

BACKEND = Path(__file__).parent.parent


def test_openapi_al_dia():
    assert RUTA.read_text(encoding="utf-8") == generar(), (
        "Ejecuta: uv run python -m flexiones.esquema_openapi, y en frontend: npm run tipos"
    )


def test_migraciones_al_dia(tmp_path):
    """Las migraciones crean justo las tablas de modelos.py, y la contraseña se puede poner."""
    entorno = {**os.environ, "FLEX_BD": str(tmp_path / "bd.db")}

    def ejecutar(*orden, **opciones):
        subprocess.run(
            [sys.executable, "-m", *orden], cwd=BACKEND, env=entorno, check=True, **opciones
        )

    ejecutar("alembic", "upgrade", "head")
    ejecutar("alembic", "check")
    ejecutar("flexiones.clave", input="una clave larga\n", text=True)
