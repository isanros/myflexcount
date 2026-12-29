"""Contraseña, sesiones y límite de intentos."""

import hashlib
import hmac
import secrets
import time
from datetime import UTC, datetime
from threading import Lock
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, Response
from sqlalchemy import delete
from sqlalchemy.orm import Session

from .ajustes import COOKIE, DESARROLLO, DURACION_SESION
from .bd import obtener_bd
from .modelos import Sesion, Usuario

N, R, P = 2**15, 8, 1


def _derivar(clave: str, sal: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(clave.encode(), salt=sal, n=n, r=r, p=p, maxmem=2**27)


def cifrar_clave(clave: str) -> str:
    sal = secrets.token_bytes(16)
    return f"scrypt${N}${R}${P}${sal.hex()}${_derivar(clave, sal, N, R, P).hex()}"


def comprobar_clave(clave: str, guardada: str) -> bool:
    _, n, r, p, sal, esperado = guardada.split("$")
    calculado = _derivar(clave, bytes.fromhex(sal), int(n), int(r), int(p))
    return hmac.compare_digest(calculado, bytes.fromhex(esperado))


class LimiteIntentos:
    """Frena los intentos de adivinar la contraseña. Es global porque solo hay un usuario."""

    def __init__(self, maximo: int = 10, ventana: float = 15 * 60):
        self.maximo, self.ventana = maximo, ventana
        self._intentos: list[float] = []
        self._cerrojo = Lock()

    def anotar(self) -> None:
        """Se anota antes de comprobar, para que los intentos simultáneos también cuenten."""
        with self._cerrojo:
            ahora = time.monotonic()
            self._intentos = [t for t in self._intentos if ahora - t < self.ventana]
            if len(self._intentos) >= self.maximo:
                espera = int(self.ventana - (ahora - self._intentos[0])) + 1
                raise HTTPException(429, "Demasiados intentos", {"Retry-After": str(espera)})
            self._intentos.append(ahora)

    def olvidar(self) -> None:
        with self._cerrojo:
            self._intentos.clear()


intentos = LimiteIntentos()


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _poner_cookie(respuesta: Response, token: str) -> None:
    respuesta.set_cookie(
        COOKIE,
        token,
        max_age=int(DURACION_SESION.total_seconds()),
        httponly=True,
        secure=not DESARROLLO,
        samesite="strict",
        path="/api",
    )


def iniciar_sesion(bd: Session, usuario: Usuario, respuesta: Response) -> None:
    ahora = datetime.now(UTC)
    bd.execute(delete(Sesion).where(Sesion.caduca < ahora))
    token = secrets.token_urlsafe(32)
    bd.add(
        Sesion(token_hash=_hash_token(token), usuario_id=usuario.id, caduca=ahora + DURACION_SESION)
    )
    bd.commit()
    _poner_cookie(respuesta, token)


def cerrar_sesion(bd: Session, token: str | None, respuesta: Response) -> None:
    if token:
        bd.execute(delete(Sesion).where(Sesion.token_hash == _hash_token(token)))
        bd.commit()
    respuesta.delete_cookie(
        COOKIE, path="/api", httponly=True, secure=not DESARROLLO, samesite="strict"
    )


TokenSesion = Annotated[str | None, Cookie(alias=COOKIE, include_in_schema=False)]


def usuario_actual(
    respuesta: Response,
    bd: Annotated[Session, Depends(obtener_bd)],
    token: TokenSesion = None,
) -> Usuario:
    sesion = bd.get(Sesion, _hash_token(token)) if token else None
    ahora = datetime.now(UTC)
    if sesion is None or sesion.caduca < ahora:
        raise HTTPException(401, "Hay que entrar")
    # Se alarga sola mientras se use, para no pedir la contraseña cada pocos meses.
    if sesion.caduca - ahora < DURACION_SESION / 2:
        sesion.caduca = ahora + DURACION_SESION
        bd.commit()
        _poner_cookie(respuesta, token)
    return bd.get_one(Usuario, sesion.usuario_id)
