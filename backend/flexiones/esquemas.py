"""Lo que entra y sale por la API."""

from datetime import UTC, date, datetime, timedelta
from typing import Annotated
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

Repeticiones = Annotated[int, Field(ge=1, le=10_000)]


class Credenciales(BaseModel):
    clave: str = Field(min_length=1, max_length=200)


class UsuarioActual(BaseModel):
    nombre: str


class SerieNueva(BaseModel):
    repeticiones: Repeticiones
    instante: AwareDatetime
    dia: date

    @model_validator(mode="after")
    def _dia_coherente(self):
        # Ninguna zona horaria se separa más de un día de UTC.
        if abs(self.dia - self.instante.astimezone(UTC).date()) > timedelta(days=1):
            raise ValueError("El día no corresponde al instante")
        return self


class SerieGuardada(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    repeticiones: int
    instante: datetime
    dia: date


class PaginaSeries(BaseModel):
    series: list[SerieGuardada]
    siguiente: str | None = Field(description="Cursor de la página siguiente")


class Dia(BaseModel):
    dia: date
    repeticiones: int
    series: int
    objetivo: int


class Resumen(BaseModel):
    hoy: int
    objetivo: int
    racha: int
    semana: int
    mes: int
    total: int


class ObjetivoNuevo(BaseModel):
    repeticiones: Repeticiones
    desde: date


class ObjetivoActual(BaseModel):
    repeticiones: int
