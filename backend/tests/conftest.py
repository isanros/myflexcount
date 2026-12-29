import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from flexiones import modelos  # noqa: F401
from flexiones.bd import Base, crear_motor, obtener_bd
from flexiones.clave import poner_clave
from flexiones.principal import app
from flexiones.seguridad import intentos

CLAVE = "una clave larga"


@pytest.fixture
def abrir(tmp_path):
    motor = crear_motor(f"sqlite:///{tmp_path}/prueba.db")
    Base.metadata.create_all(motor)
    yield sessionmaker(motor, expire_on_commit=False)
    motor.dispose()


@pytest.fixture
def anonimo(abrir):
    def bd_de_prueba():
        with abrir() as bd:
            yield bd

    with abrir() as bd:
        poner_clave(bd, CLAVE)
    intentos.olvidar()
    app.dependency_overrides[obtener_bd] = bd_de_prueba
    yield TestClient(app, base_url="https://flexiones.prueba")
    app.dependency_overrides.clear()


@pytest.fixture
def cliente(anonimo):
    assert anonimo.post("/api/entrar", json={"clave": CLAVE}).status_code == 200
    return anonimo
