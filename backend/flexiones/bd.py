"""Conexión con SQLite."""

from collections.abc import Iterator
from datetime import UTC, datetime

from sqlalchemy import DateTime, Engine, TypeDecorator, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .ajustes import URL_BD


class Base(DeclarativeBase):
    pass


class InstanteUTC(TypeDecorator[datetime]):
    """SQLite no guarda la zona horaria: se escribe siempre en UTC y se devuelve con zona."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return None if value is None else value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value, dialect):
        return None if value is None else value.replace(tzinfo=UTC)


def crear_motor(url: str) -> Engine:
    motor = create_engine(url)

    @event.listens_for(motor, "connect")
    def _preparar(conexion, _):
        conexion.execute("PRAGMA journal_mode=WAL")
        conexion.execute("PRAGMA foreign_keys=ON")
        conexion.execute("PRAGMA busy_timeout=5000")

    return motor


motor = crear_motor(URL_BD)
abrir_sesion = sessionmaker(motor, expire_on_commit=False)


def obtener_bd() -> Iterator[Session]:
    with abrir_sesion() as bd:
        yield bd
