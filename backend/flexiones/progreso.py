"""Cálculos del panel. Funciones puras, sin base de datos."""

from bisect import bisect_right
from collections.abc import Mapping, Sequence
from datetime import date, timedelta

UN_DIA = timedelta(days=1)


def objetivo_del_dia(objetivos: Sequence[tuple[date, int]], dia: date) -> int:
    """Meta vigente ese día. `objetivos` va ordenado por fecha y no está vacío."""
    posicion = bisect_right(objetivos, dia, key=lambda o: o[0])
    return objetivos[max(posicion - 1, 0)][1]


def calcular_racha(
    por_dia: Mapping[date, int], objetivos: Sequence[tuple[date, int]], hoy: date
) -> int:
    """Días seguidos cumpliendo la meta. Hoy suma si ya está cumplida, pero no rompe la racha."""

    def cumplido(dia: date) -> bool:
        return por_dia.get(dia, 0) >= objetivo_del_dia(objetivos, dia)

    dia = hoy if cumplido(hoy) else hoy - UN_DIA
    racha = 0
    while cumplido(dia):
        racha += 1
        dia -= UN_DIA
    return racha


def sumar_desde(por_dia: Mapping[date, int], desde: date, hasta: date) -> int:
    return sum(n for dia, n in por_dia.items() if desde <= dia <= hasta)
