from datetime import UTC, datetime, timedelta

import pytest
from conftest import CLAVE
from sqlalchemy import select, update

from flexiones.ajustes import DURACION_SESION
from flexiones.clave import poner_clave
from flexiones.modelos import Sesion

ID = "0b5d3c3e-6c1f-4f0e-9d53-0d4a3c1f7a10"


@pytest.mark.parametrize(
    ("metodo", "ruta"),
    [
        ("GET", "/api/yo"),
        ("GET", "/api/series"),
        ("PUT", f"/api/series/{ID}"),
        ("DELETE", f"/api/series/{ID}"),
        ("GET", "/api/dias?desde=2026-01-01&hasta=2026-01-02"),
        ("GET", "/api/resumen?hoy=2026-01-01"),
        ("PUT", "/api/objetivo"),
    ],
)
def test_sin_sesion_no_se_ve_nada(anonimo, metodo, ruta):
    assert anonimo.request(metodo, ruta).status_code == 401


def test_cookie_protegida(anonimo):
    cookie = anonimo.post("/api/entrar", json={"clave": CLAVE}).headers["set-cookie"].lower()
    assert "httponly" in cookie and "secure" in cookie and "samesite=strict" in cookie
    assert anonimo.get("/api/yo").status_code == 200


def test_clave_incorrecta(anonimo):
    assert anonimo.post("/api/entrar", json={"clave": "otra"}).status_code == 401
    assert anonimo.get("/api/yo").status_code == 401


def test_limite_de_intentos(anonimo):
    codigos = [
        anonimo.post("/api/entrar", json={"clave": "otra"}).status_code for _ in range(11)
    ]
    assert codigos == [401] * 10 + [429]
    # Tampoco vale la buena hasta que pase el tiempo.
    respuesta = anonimo.post("/api/entrar", json={"clave": CLAVE})
    assert respuesta.status_code == 429 and int(respuesta.headers["retry-after"]) > 0


def test_salir_invalida_el_token(cliente):
    token = cliente.cookies["flexiones_sesion"]
    assert cliente.post("/api/salir").status_code == 204
    assert cliente.get("/api/yo").status_code == 401
    cabecera = {"cookie": f"flexiones_sesion={token}"}
    assert cliente.get("/api/yo", headers=cabecera).status_code == 401


def test_cambiar_la_clave_cierra_las_sesiones(cliente, abrir):
    with abrir() as bd:
        poner_clave(bd, "otra clave larga")
    assert cliente.get("/api/yo").status_code == 401
    assert cliente.post("/api/entrar", json={"clave": "otra clave larga"}).status_code == 200


def test_sesion_caducada(cliente, abrir):
    with abrir() as bd:
        bd.execute(update(Sesion).values(caduca=datetime.now(UTC) - timedelta(seconds=1)))
        bd.commit()
    assert cliente.get("/api/yo").status_code == 401


def test_la_sesion_se_alarga_con_el_uso(cliente, abrir):
    with abrir() as bd:
        bd.execute(update(Sesion).values(caduca=datetime.now(UTC) + timedelta(days=5)))
        bd.commit()
    assert "set-cookie" in cliente.get("/api/yo").headers
    with abrir() as bd:
        caduca = bd.scalar(select(Sesion.caduca))
    assert caduca > datetime.now(UTC) + DURACION_SESION - timedelta(minutes=1)


@pytest.mark.parametrize("origen", ["cross-site", "same-site"])
def test_rechaza_otras_webs(cliente, origen):
    respuesta = cliente.post("/api/salir", headers={"sec-fetch-site": origen})
    assert respuesta.status_code == 403
    assert cliente.get("/api/yo").status_code == 200
