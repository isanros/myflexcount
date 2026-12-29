"""Tablas."""

from datetime import date, datetime

from sqlalchemy import CheckConstraint, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from .bd import Base, InstanteUTC


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(50), unique=True)
    clave: Mapped[str] = mapped_column(String(300))


class Sesion(Base):
    __tablename__ = "sesiones"

    # Solo se guarda el hash: quien lea la base de datos no puede suplantar la sesión.
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"))
    caduca: Mapped[datetime] = mapped_column(InstanteUTC)


class Serie(Base):
    __tablename__ = "series"
    __table_args__ = (
        CheckConstraint("repeticiones > 0", name="repeticiones_positivas"),
        Index("series_por_dia", "usuario_id", "dia"),
        Index("series_por_instante", "usuario_id", "instante", "id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    usuario_id: Mapped[int] = mapped_column(ForeignKey("usuarios.id", ondelete="CASCADE"))
    repeticiones: Mapped[int]
    instante: Mapped[datetime] = mapped_column(InstanteUTC)
    dia: Mapped[date]  # día local de quien entrena, no el de UTC


class Objetivo(Base):
    """Cada meta vale desde su fecha hasta la siguiente. Así cambiarla no altera el pasado."""

    __tablename__ = "objetivos"

    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("usuarios.id", ondelete="CASCADE"), primary_key=True
    )
    desde: Mapped[date] = mapped_column(primary_key=True)
    repeticiones: Mapped[int]
