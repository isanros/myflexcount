"""Rutas de la API."""

from datetime import UTC, date, datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import delete, func, select, text, tuple_
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from . import esquemas as e
from .ajustes import DESARROLLO
from .bd import obtener_bd
from .modelos import Objetivo, Serie, Usuario
from .progreso import calcular_racha, objetivo_del_dia, sumar_desde
from .seguridad import (
    TokenSesion,
    cerrar_sesion,
    comprobar_clave,
    iniciar_sesion,
    intentos,
    usuario_actual,
)

app = FastAPI(
    title="Flexiones",
    version="2",
    docs_url="/api/docs" if DESARROLLO else None,
    redoc_url=None,
    openapi_url="/api/openapi.json" if DESARROLLO else None,
)
api = APIRouter(prefix="/api")

BD = Annotated[Session, Depends(obtener_bd)]
Yo = Annotated[Usuario, Depends(usuario_actual)]


@app.middleware("http")
async def solo_desde_la_app(request: Request, siguiente):
    """Rechaza los cambios que pida otra web. Se suma a la cookie SameSite=Strict."""
    origen = request.headers.get("sec-fetch-site", "same-origin")
    if request.method not in ("GET", "HEAD") and origen not in ("same-origin", "none"):
        return JSONResponse({"detail": "Origen no permitido"}, 403)
    respuesta = await siguiente(request)
    respuesta.headers["Cache-Control"] = "no-store"
    return respuesta


# ---------- Sesión ----------


@api.get("/salud", include_in_schema=False)
def salud(bd: BD) -> dict[str, str]:
    bd.execute(text("SELECT 1 FROM usuarios LIMIT 1"))
    return {"estado": "ok"}


@api.post("/entrar")
def entrar(datos: e.Credenciales, respuesta: Response, bd: BD) -> e.UsuarioActual:
    usuario = bd.scalar(select(Usuario).order_by(Usuario.id).limit(1))
    if usuario is None:
        raise HTTPException(503, "Falta crear la contraseña en el servidor")
    intentos.anotar()
    if not comprobar_clave(datos.clave, usuario.clave):
        raise HTTPException(401, "Contraseña incorrecta")
    intentos.olvidar()
    iniciar_sesion(bd, usuario, respuesta)
    return e.UsuarioActual(nombre=usuario.nombre)


@api.post("/salir", status_code=204)
def salir(respuesta: Response, bd: BD, token: TokenSesion = None) -> None:
    cerrar_sesion(bd, token, respuesta)


@api.get("/yo")
def yo(usuario: Yo) -> e.UsuarioActual:
    return e.UsuarioActual(nombre=usuario.nombre)


# ---------- Series ----------


@api.put("/series/{id}")
def guardar_serie(id: UUID, datos: e.SerieNueva, usuario: Yo, bd: BD) -> e.SerieGuardada:
    # El móvil elige el id y puede repetir el envío si se corta la conexión: la segunda vez
    # no hace nada.
    bd.execute(
        insert(Serie)
        .values(id=str(id), usuario_id=usuario.id, **datos.model_dump())
        .on_conflict_do_nothing()
    )
    bd.commit()
    return e.SerieGuardada.model_validate(bd.get_one(Serie, str(id)))


# El cursor lleva la posición entera: sigue valiendo aunque se borre la serie de la que salió.
def crear_cursor(serie: Serie) -> str:
    return f"{serie.instante.isoformat()}|{serie.id}"


def leer_cursor(cursor: str) -> tuple[datetime, str]:
    instante, _, id = cursor.partition("|")
    try:
        return datetime.fromisoformat(instante), str(UUID(id))
    except ValueError:
        raise HTTPException(422, "Cursor no válido") from None


@api.get("/series")
def listar_series(
    usuario: Yo,
    bd: BD,
    antes: Annotated[str | None, Query(description="Cursor de la página anterior")] = None,
    limite: Annotated[int, Query(ge=1, le=500)] = 50,
) -> e.PaginaSeries:
    consulta = select(Serie).where(Serie.usuario_id == usuario.id)
    if antes:
        consulta = consulta.where(tuple_(Serie.instante, Serie.id) < leer_cursor(antes))
    orden = consulta.order_by(Serie.instante.desc(), Serie.id.desc())
    filas = bd.scalars(orden.limit(limite + 1)).all()
    pagina = filas[:limite]
    return e.PaginaSeries(
        series=[e.SerieGuardada.model_validate(s) for s in pagina],
        siguiente=crear_cursor(pagina[-1]) if len(filas) > limite else None,
    )


@api.delete("/series/{id}", status_code=204)
def borrar_serie(id: UUID, usuario: Yo, bd: BD) -> None:
    bd.execute(delete(Serie).where(Serie.id == str(id), Serie.usuario_id == usuario.id))
    bd.commit()


# ---------- Progreso ----------


def leer_objetivos(bd: Session, usuario: Usuario) -> list[tuple[date, int]]:
    consulta = (
        select(Objetivo.desde, Objetivo.repeticiones)
        .where(Objetivo.usuario_id == usuario.id)
        .order_by(Objetivo.desde)
    )
    return [(desde, repeticiones) for desde, repeticiones in bd.execute(consulta)]


@api.get("/dias")
def listar_dias(desde: date, hasta: date, usuario: Yo, bd: BD) -> list[e.Dia]:
    """Solo devuelve los días con alguna serie."""
    objetivos = leer_objetivos(bd, usuario)
    consulta = (
        select(Serie.dia, func.sum(Serie.repeticiones), func.count())
        .where(Serie.usuario_id == usuario.id, Serie.dia.between(desde, hasta))
        .group_by(Serie.dia)
        .order_by(Serie.dia)
    )
    return [
        e.Dia(
            dia=dia,
            repeticiones=repeticiones,
            series=series,
            objetivo=objetivo_del_dia(objetivos, dia),
        )
        for dia, repeticiones, series in bd.execute(consulta)
    ]


@api.get("/resumen")
def resumen(hoy: date, usuario: Yo, bd: BD) -> e.Resumen:
    objetivos = leer_objetivos(bd, usuario)
    consulta = (
        select(Serie.dia, func.sum(Serie.repeticiones))
        .where(Serie.usuario_id == usuario.id)
        .group_by(Serie.dia)
    )
    por_dia = {dia: repeticiones for dia, repeticiones in bd.execute(consulta)}
    lunes = hoy - timedelta(days=hoy.weekday())
    return e.Resumen(
        hoy=por_dia.get(hoy, 0),
        objetivo=objetivo_del_dia(objetivos, hoy),
        racha=calcular_racha(por_dia, objetivos, hoy),
        semana=sumar_desde(por_dia, lunes, hoy),
        mes=sumar_desde(por_dia, hoy.replace(day=1), hoy),
        total=sum(por_dia.values()),
    )


@api.put("/objetivo")
def cambiar_objetivo(datos: e.ObjetivoNuevo, usuario: Yo, bd: BD) -> e.ObjetivoActual:
    # La fecha la pone el móvil, que sabe en qué día vive el usuario. No puede tocar el pasado.
    if abs(datos.desde - datetime.now(UTC).date()) > timedelta(days=1):
        raise HTTPException(422, "El objetivo solo se puede cambiar desde hoy")
    bd.execute(
        insert(Objetivo)
        .values(usuario_id=usuario.id, desde=datos.desde, repeticiones=datos.repeticiones)
        .on_conflict_do_update(
            index_elements=["usuario_id", "desde"], set_={"repeticiones": datos.repeticiones}
        )
    )
    bd.commit()
    return e.ObjetivoActual(repeticiones=datos.repeticiones)


app.include_router(api)
