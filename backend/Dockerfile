FROM python:3.13-slim-bookworm AS dependencias
WORKDIR /app
RUN pip install --no-cache-dir uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

FROM python:3.13-slim-bookworm
WORKDIR /app
RUN useradd --uid 1000 flexiones && install -d -o flexiones /datos
COPY --from=dependencias /app/.venv .venv
COPY alembic.ini ./
COPY migraciones migraciones
COPY flexiones flexiones
ENV PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 FLEX_BD=/datos/flexiones.db
USER flexiones
VOLUME /datos
EXPOSE 8000
HEALTHCHECK --interval=30s --start-period=20s --start-interval=1s \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/salud', timeout=3)"]
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn flexiones.principal:app --host 0.0.0.0 --port 8000"]
