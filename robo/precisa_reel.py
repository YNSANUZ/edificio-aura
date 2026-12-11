"""Reserva do Reel diário: se já passou das 19h45 (Brasília) e o Reel de hoje não saiu nem foi pedido,
sai com código 0 (o robô então dispara o workflow "Reel da Nave"). Pede no máximo 1 vez por dia."""
import json, sys, time
from pathlib import Path

ESTADO = Path(__file__).resolve().parent.parent / "estado"
br = time.gmtime(time.time() - 3 * 3600)
hoje = time.strftime("%Y-%m-%d", br)
feitos = json.loads((ESTADO / "reels.json").read_text(encoding="utf-8")) if (ESTADO / "reels.json").exists() else []
marca = ESTADO / "reel_pedido.txt"
if br.tm_hour * 60 + br.tm_min < 19 * 60 + 45 or any(r["dia"] == hoje for r in feitos) \
        or (marca.exists() and marca.read_text().strip() == hoje):
    sys.exit(1)
marca.write_text(hoje + "\n")
sys.exit(0)
