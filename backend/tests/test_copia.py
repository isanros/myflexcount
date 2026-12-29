import sqlite3

from flexiones.copia import copiar


def test_la_copia_incluye_lo_ultimo_y_se_puede_abrir(tmp_path):
    ruta = tmp_path / "viva.db"
    viva = sqlite3.connect(ruta)
    viva.execute("PRAGMA journal_mode=WAL")
    viva.execute("CREATE TABLE t (n)")
    viva.execute("INSERT INTO t VALUES (7)")
    viva.commit()  # sigue abierta: el dato está solo en el archivo -wal

    copia = tmp_path / "copia.db"
    copia.write_bytes(copiar(str(ruta)))
    viva.close()
    assert sqlite3.connect(copia).execute("SELECT n FROM t").fetchall() == [(7,)]
