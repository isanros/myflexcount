from datetime import UTC, date, datetime, timedelta

from test_series import guardar

from flexiones.progreso import calcular_racha, objetivo_del_dia

HOY = date(2026, 3, 11)  # miércoles
META_50 = [(date(2000, 1, 1), 50)]


def dias(*repeticiones, hasta=HOY):
    """La última cifra es la de `hasta`; las anteriores, los días previos."""
    return {hasta - timedelta(days=i): n for i, n in enumerate(reversed(repeticiones))}


def test_racha_con_hoy_cumplido():
    assert calcular_racha(dias(50, 60, 50), META_50, HOY) == 3


def test_hoy_pendiente_no_rompe_la_racha():
    assert calcular_racha(dias(50, 60, 10), META_50, HOY) == 2


def test_un_hueco_corta_la_racha():
    assert calcular_racha(dias(50, 50, 0, 50, 50), META_50, HOY) == 2
    assert calcular_racha(dias(50, 49, 10), META_50, HOY) == 0
    assert calcular_racha({}, META_50, HOY) == 0


def test_subir_la_meta_no_rompe_la_racha():
    objetivos = [*META_50, (HOY, 100)]
    assert calcular_racha(dias(50, 50, 60), objetivos, HOY) == 2
    assert calcular_racha(dias(50, 50, 100), objetivos, HOY) == 3


def test_objetivo_vigente():
    objetivos = [(date(2026, 1, 1), 50), (date(2026, 2, 1), 80)]
    assert objetivo_del_dia(objetivos, date(2025, 12, 31)) == 50
    assert objetivo_del_dia(objetivos, date(2026, 1, 31)) == 50
    assert objetivo_del_dia(objetivos, date(2026, 2, 1)) == 80


def test_resumen(cliente):
    for dia, repeticiones in {
        "2026-02-28": 5,  # otro mes
        "2026-03-08": 10,  # domingo: mismo mes, otra semana
        "2026-03-09": 50,
        "2026-03-10": 55,
        "2026-03-11": 20,
    }.items():
        guardar(cliente, repeticiones, f"{dia}T10:00:00Z")
    assert cliente.get("/api/resumen?hoy=2026-03-11").json() == {
        "hoy": 20,
        "objetivo": 50,
        "racha": 2,
        "semana": 125,
        "mes": 135,
        "total": 140,
    }


def test_cambiar_el_objetivo(cliente):
    hoy = datetime.now(UTC).date()
    ayer = hoy - timedelta(days=1)
    guardar(cliente, 50, f"{ayer}T10:00:00Z")
    for meta in (70, 80):  # dos cambios el mismo día
        respuesta = cliente.put(
            "/api/objetivo", json={"repeticiones": meta, "desde": str(hoy)}
        )
        assert respuesta.status_code == 200
    resumen = cliente.get(f"/api/resumen?hoy={hoy}").json()
    assert (resumen["objetivo"], resumen["racha"]) == (80, 1)
    assert cliente.get(f"/api/dias?desde={ayer}&hasta={hoy}").json()[0]["objetivo"] == 50


def test_el_objetivo_no_cambia_el_pasado(cliente):
    datos = {"repeticiones": 1, "desde": "2020-01-01"}
    assert cliente.put("/api/objetivo", json=datos).status_code == 422
