"""Diz se é hora de pedir o Reel da batalha de hoje (código 0 = pede; o robô então dispara o workflow "Reel da Nave").
Os horários das tentativas ficam em src/horario.json ("reel"): com a batalha ao meio-dia, 12h30, 15h45, 19h45 e 21h45,
porque o Instagram já recusou envios perto do meio-dia e aceitou à noite. Uma tentativa por horário; se o Reel de hoje
já saiu (reels.json), não pede mais. O reel.py também confere, então nunca sai 2 vezes no mesmo dia."""
import json, sys, time
from pathlib import Path
import horario

ESTADO = Path(__file__).resolve().parent.parent / "estado"


def tentativa(agora, pedido, feitos, h=None):
    """nº da tentativa a pedir agora, ou 0. `pedido` = o que está em reel_sigma_pedido.txt ('2026-12-29' ou '2026-12-29 2')"""
    hoje = horario.dia(agora)
    if any(r["dia"] == hoje and r.get("sigma") for r in feitos):
        return 0
    br = time.gmtime(agora - 3 * 3600)
    minuto = br.tm_hour * 60 + br.tm_min
    p = pedido.split()
    ja = (int(p[1]) if len(p) > 1 else 1) if p and p[0] == hoje else 0
    abertas = sum(minuto >= m for m in horario.chances_do_reel(hoje, h))   # se o robô ficou parado, não acumula: pede só a mais nova
    return abertas if abertas > ja else 0


if __name__ == "__main__":
    arq, marca = ESTADO / "reels.json", ESTADO / "reel_sigma_pedido.txt"
    n = tentativa(time.time(), marca.read_text().strip() if marca.exists() else "", json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else [])
    if not n:
        sys.exit(1)
    marca.write_text(horario.dia() + (f" {n}" if n > 1 else "") + "\n")
