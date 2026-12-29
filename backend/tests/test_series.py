from uuid import uuid4


def guardar(cliente, repeticiones, instante, dia=None, id=None):
    id = id or str(uuid4())
    cuerpo = {"repeticiones": repeticiones, "instante": instante, "dia": dia or instante[:10]}
    return id, cliente.put(f"/api/series/{id}", json=cuerpo)


def test_repetir_el_envio_no_duplica(cliente):
    id, primera = guardar(cliente, 12, "2026-03-10T10:00:00Z")
    _, segunda = guardar(cliente, 12, "2026-03-10T10:00:00Z", id=id)
    assert primera.status_code == segunda.status_code == 200
    assert primera.json() == segunda.json()
    assert len(cliente.get("/api/series").json()["series"]) == 1


def test_cuenta_en_el_dia_local(cliente):
    # Las 00:30 en Madrid son las 22:30 del día anterior en UTC.
    guardar(cliente, 20, "2026-07-02T00:30:00+02:00", dia="2026-07-02")
    dias = cliente.get("/api/dias?desde=2026-07-01&hasta=2026-07-03").json()
    assert [(d["dia"], d["repeticiones"]) for d in dias] == [("2026-07-02", 20)]
    assert cliente.get("/api/series").json()["series"][0]["instante"] == "2026-07-01T22:30:00Z"


def test_rechaza_datos_incoherentes(cliente):
    assert guardar(cliente, 0, "2026-03-10T10:00:00Z")[1].status_code == 422
    assert guardar(cliente, 5, "2026-03-10T10:00:00Z", dia="2026-03-20")[1].status_code == 422
    assert guardar(cliente, 5, "2026-03-10T10:00:00")[1].status_code == 422  # sin zona horaria


def test_paginas_aunque_se_borre_la_ultima_vista(cliente):
    for hora in range(5):
        guardar(cliente, hora + 1, f"2026-03-10T1{hora}:00:00Z")
    # Dos series en el mismo instante no se pueden perder entre páginas.
    guardar(cliente, 6, "2026-03-10T12:00:00Z")
    primera = cliente.get("/api/series?limite=3").json()
    cliente.delete(f"/api/series/{primera['series'][-1]['id']}")
    segunda = cliente.get(
        "/api/series", params={"limite": 3, "antes": primera["siguiente"]}
    ).json()
    vistas = [s["repeticiones"] for s in primera["series"] + segunda["series"]]
    assert sorted(vistas) == [1, 2, 3, 4, 5, 6]
    assert segunda["siguiente"] is None


def test_cursor_no_valido(cliente):
    assert cliente.get("/api/series?antes=nada").status_code == 422


def test_borrar(cliente):
    id, _ = guardar(cliente, 9, "2026-03-10T10:00:00Z")
    assert cliente.delete(f"/api/series/{id}").status_code == 204
    assert cliente.delete(f"/api/series/{id}").status_code == 204
    assert cliente.get("/api/series").json()["series"] == []
