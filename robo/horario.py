"""Horário da batalha para a parte em Python. Lê a mesma configuração do site: src/horario.json (veja src/horario.ts)."""
import json, time
from pathlib import Path

H = json.loads((Path(__file__).resolve().parent.parent / "src" / "horario.json").read_text(encoding="utf-8"))


def dia(seg=None):
    """dia em Brasília: '2026-12-29'"""
    return time.strftime("%Y-%m-%d", time.gmtime((time.time() if seg is None else seg) - 3 * 3600))


def hora_do_dia(d, h=None):
    h = h or H
    return h["depois"] if h["troca"] and d >= h["troca"] else h["antes"]


def hora_da_proxima(seg=None, h=None):
    """hora da batalha de agora (até 20 min depois do início) ou da próxima"""
    seg = time.time() if seg is None else seg
    br = time.gmtime(seg - 3 * 3600)
    n = hora_do_dia(dia(seg), h)
    return n if br.tm_hour * 60 + br.tm_min < n * 60 + 20 else hora_do_dia(dia(seg + 86400), h)


def texto_hora(seg=None, h=None):
    n = hora_da_proxima(seg, h)
    return "ao meio-dia" if n == 12 else f"às {n}h"


def chances_do_reel(d, h=None):
    """minutos do dia em que o Reel pode ser pedido (1ª, 2ª... tentativa)"""
    h = h or H
    return [int(x[:2]) * 60 + int(x[3:]) for x in h["reel"][str(hora_do_dia(d, h))]]
