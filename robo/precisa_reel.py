"""Pede o Reel diário: a partir das 11h00 (Brasília), se o Reel de hoje ainda não saiu nem foi pedido,
sai com código 0 (o robô então dispara o workflow "Reel da Nave"). A gravação leva de 20 a 50 min e o
reel.py espera dar 12h00 para postar, então o Reel entra no Instagram ao meio-dia.
Se falhar, pede de novo a partir das 13h30 (ainda perto do meio-dia) e, por último, a partir das 19h45.
No máximo 3 pedidos por dia (o workflow roda um de cada vez, e o reel.py não posta 2 vezes no mesmo dia)."""
import json, sys, time
from pathlib import Path

ESTADO = Path(__file__).resolve().parent.parent / "estado"
br = time.gmtime(time.time() - 3 * 3600)
hoje = time.strftime("%Y-%m-%d", br)
minuto = br.tm_hour * 60 + br.tm_min
feitos = json.loads((ESTADO / "reels.json").read_text(encoding="utf-8")) if (ESTADO / "reels.json").exists() else []
marca = ESTADO / "reel_pedido.txt"
pedido = marca.read_text().strip() if marca.exists() else ""
if any(r["dia"] == hoje for r in feitos):
    sys.exit(1)
if pedido != hoje and not pedido.startswith(hoje + " ") and minuto >= 11 * 60:
    marca.write_text(hoje + "\n")          # 1º pedido do dia (para sair ao meio-dia)
    sys.exit(0)
if pedido == hoje and minuto >= 13 * 60 + 30:
    marca.write_text(hoje + " 2\n")        # 2ª chance, logo depois do almoço
    sys.exit(0)
if pedido == hoje + " 2" and minuto >= 19 * 60 + 45:
    marca.write_text(hoje + " 3\n")        # 3ª chance, à noite
    sys.exit(0)
sys.exit(1)
