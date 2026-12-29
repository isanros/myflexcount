"""Crea o cambia la contraseña: python -m flexiones.clave"""

import sys
from datetime import date
from getpass import getpass

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .ajustes import OBJETIVO_INICIAL
from .bd import abrir_sesion
from .modelos import Objetivo, Sesion, Usuario
from .seguridad import cifrar_clave

LARGO_MINIMO = 10


def poner_clave(bd: Session, clave: str) -> None:
    usuario = bd.scalar(select(Usuario).order_by(Usuario.id).limit(1))
    if usuario is None:
        usuario = Usuario(nombre="yo", clave=cifrar_clave(clave))
        bd.add(usuario)
        bd.flush()
        bd.add(
            Objetivo(usuario_id=usuario.id, desde=date(2000, 1, 1), repeticiones=OBJETIVO_INICIAL)
        )
    else:
        usuario.clave = cifrar_clave(clave)
        bd.execute(delete(Sesion))  # cambiarla cierra la sesión en todos los dispositivos
    bd.commit()


def principal() -> None:
    clave = getpass("Contraseña nueva: ") if sys.stdin.isatty() else sys.stdin.readline().rstrip("\n")
    if len(clave) < LARGO_MINIMO:
        sys.exit(f"Tiene que tener al menos {LARGO_MINIMO} caracteres.")
    if sys.stdin.isatty() and getpass("Repítela: ") != clave:
        sys.exit("No coinciden. No se ha cambiado nada.")
    with abrir_sesion() as bd:
        poner_clave(bd, clave)
    print("Contraseña guardada.")


if __name__ == "__main__":
    principal()
