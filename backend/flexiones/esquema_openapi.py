"""Escribe openapi.json, de donde salen los tipos del front: python -m flexiones.esquema_openapi"""

import json
from pathlib import Path

from .principal import app

RUTA = Path(__file__).parent.parent / "openapi.json"


def generar() -> str:
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    RUTA.write_text(generar(), encoding="utf-8")
