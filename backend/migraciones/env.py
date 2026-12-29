from alembic import context

from flexiones import modelos  # noqa: F401  (registra las tablas)
from flexiones.bd import Base, motor

with motor.connect() as conexion:
    # render_as_batch: SQLite no sabe modificar columnas y hay que rehacer la tabla.
    context.configure(connection=conexion, target_metadata=Base.metadata, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()
