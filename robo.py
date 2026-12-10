"""Robô do Palco do Grito (roda no GitHub Actions a cada 10 min).
1) Lê os comentários dos posts "PALCO DO GRITO" dos últimos dias (com curtidas).
2) Filtra (filtro.py) e monta a fila: 1 grito por pessoa, ordenado por curtidas.
3) Nos horários de show, grava o Reel (gravar_reel.py) com até 5 gritos e POSTA sozinho.
Estado em estado/palco.json. Uso:
  python robo.py               -> um ciclo normal
  python robo.py --diagnostico -> testa tokens/permissões (não posta)
  python robo.py --ensaio      -> faz tudo (inclusive o vídeo) mas NÃO posta
"""
import json, os, subprocess, sys, time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import filtro, instagram

AQUI = Path(__file__).resolve().parent
EST = AQUI / "estado" / "palco.json"
LOG = AQUI / "estado" / "log.txt"
BRT = timezone(timedelta(hours=-3))

MARCA = "palco do grito"          # só conta comentários de posts com isso na legenda
DIAS_FILA = 3                     # um grito vale por 3 dias
SHOWS = [(12, 10), (16, 10), (20, 1)]   # (hora, mínimo de gritos na fila): 20h sai com 1 só; 12h e 16h só com fila cheia
JANELA_H = 3                      # se perdeu o horário, ainda faz até 3 h depois
VAGAS = 5
TEMAS = [
    "Grite a pior desculpa que você já deu", "Grite o que sua mãe sempre fala", "Grite o que você queria falar pro seu chefe",
    "Grite sua confissão mais boba", "Grite o que te tira do sério", "Grite uma indireta (sem nome!)",
    "Grite seu maior medo", "Grite o que você faria com 1 milhão", "Grite a mentira que você mais conta",
    "Grite o que você odeia na segunda-feira", "Grite uma declaração de amor (sem nome!)", "Grite o que você mudaria no Brasil",
    "Grite a frase que define sua vida", "Grite o que você comeria agora", "Grite seu sonho mais doido",
    "Grite o que você nunca teve coragem de falar", "Grite seu pior mico", "Grite um conselho pra você de 10 anos atrás",
]
HASHTAGS = "#palcodogrito #grito #desabafo #humor #comenteaura"


def agora():
    return datetime.now(BRT)


def log(msg):
    linha = f"{agora():%d/%m %H:%M} {msg}"
    print(linha, flush=True)
    LOG.parent.mkdir(exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(linha + "\n")
    # mantém o log curto
    ls = LOG.read_text(encoding="utf-8").splitlines()
    if len(ls) > 600:
        LOG.write_text("\n".join(ls[-400:]) + "\n", encoding="utf-8")


def ler_estado():
    if EST.exists():
        return json.loads(EST.read_text(encoding="utf-8"))
    return {"fila": {}, "mostrados": [], "recusados": {}, "shows": [], "tema": 0, "eu": None}


def salvar(e):
    EST.parent.mkdir(exist_ok=True)
    e["mostrados"] = e["mostrados"][-3000:]
    EST.write_text(json.dumps(e, ensure_ascii=False, indent=1), encoding="utf-8")


def coletar(conta, e):
    mostrados, novos = set(e["mostrados"]), 0
    fila = e["fila"]
    arq_bloq = AQUI / "estado" / "bloqueados.txt"   # quem pediu "APAGAR MEUS DADOS": 1 @ por linha, nunca entra na fila
    bloq = {l.strip().lstrip("@").lower() for l in arq_bloq.read_text(encoding="utf-8").splitlines()} if arq_bloq.exists() else set()
    lidos, vistos = set(), set()
    for p in conta.posts_recentes(dias=DIAS_FILA + 1):
        if MARCA not in (p.get("caption") or "").lower():
            continue
        if p.get("permalink") and p["timestamp"] > (e.get("post_atual") or {}).get("ts", ""):
            e["post_atual"] = {"link": p["permalink"], "ts": p["timestamp"]}   # post mais novo do palco (o site manda comentar nele)
        lidos.add(p["id"])
        if not p.get("comments_count"):
            continue
        for c in conta.comentarios(p["id"]):
            cid, u = c["id"], c.get("username") or ""
            vistos.add(cid)
            if not u or u == e.get("eu") or cid in mostrados or u.lower() in bloq:
                continue
            if cid in fila:
                fila[cid]["curtidas"] = c.get("like_count", 0)
                continue
            if cid in e["recusados"]:
                continue
            txt = filtro.limpar(c.get("text", ""), u)
            if not txt:
                e["recusados"][cid] = filtro.motivo_recusa(c.get("text", ""), u) or "texto"
                continue
            fila[cid] = {"u": u, "texto": txt, "curtidas": c.get("like_count", 0), "ts": c.get("timestamp", ""), "post": p["id"]}
            novos += 1
    # quem apagou o comentário ou pediu para sair, sai da fila
    for cid in [k for k, v in fila.items() if (v["post"] in lidos and k not in vistos) or v["u"].lower() in bloq]:
        del fila[cid]
    # expira gritos velhos e limita recusados guardados
    corte = (datetime.now(timezone.utc) - timedelta(days=DIAS_FILA)).strftime("%Y-%m-%dT%H:%M:%S")
    for cid in [k for k, v in fila.items() if v["ts"][:19] < corte]:
        del fila[cid]
    if len(e["recusados"]) > 3000:
        e["recusados"] = dict(list(e["recusados"].items())[-2000:])
    return novos


def ordenar(e):
    """1 grito por pessoa (o mais curtido), fila por curtidas e depois por quem chegou primeiro."""
    melhor, f = {}, e["fila"]
    for cid, v in f.items():
        a = melhor.get(v["u"])
        if a is None or (v["curtidas"], f[a]["ts"]) > (f[a]["curtidas"], v["ts"]):
            melhor[v["u"]] = cid
    ids = sorted(melhor.values(), key=lambda k: (-e["fila"][k]["curtidas"], e["fila"][k]["ts"]))
    return ids


def show_devido(e, n_fila):
    h = agora()
    feitos = {s["slot"] for s in e["shows"]}
    for hora, minimo in SHOWS:
        ini = h.replace(hour=hora, minute=0, second=0, microsecond=0)
        slot = f"{ini:%Y-%m-%d}-{hora}"
        if ini <= h < ini + timedelta(hours=JANELA_H) and slot not in feitos and n_fila >= minimo:
            return slot
    return None


def legenda(vencedores, tema, proximo):
    nomes = " ".join("@" + v["u"] for v in vencedores)
    return (f"🎤 PALCO DO GRITO — {tema}\n\n"
            f"No palco hoje: {nomes} 🔥\n\n"
            f"Quer subir no palco? Comenta o teu grito aqui embaixo 👇\n"
            f"Os mais curtidos gritam no próximo show!\n"
            f"Próximo tema: {proximo}\n\n{HASHTAGS}")


def fazer_show(conta, e, ids, slot, ensaio=False):
    tema, proximo = TEMAS[e["tema"] % len(TEMAS)], TEMAS[(e["tema"] + 1) % len(TEMAS)]
    venc = [{"u": e["fila"][k]["u"], "texto": e["fila"][k]["texto"], "curtidas": e["fila"][k]["curtidas"]} for k in ids[:VAGAS]]
    plateia = [e["fila"][k]["u"] for k in ids[VAGAS:VAGAS + 31]]
    roteiro = {"tema": tema, "proximo_tema": proximo,
               "tempos": {"intro": 2.6, "fila": 3.0, "vez": 3.9, "andar": 1.0, "grito": 2.4, "final": 3.6},
               "plateia": plateia, "vencedores": venc}
    (AQUI / "roteiro_show.json").write_text(json.dumps(roteiro, ensure_ascii=False, indent=1), encoding="utf-8")
    log(f"show {slot}: {len(venc)} no palco ({', '.join(v['u'] for v in venc)}), {len(plateia)} na plateia")
    subprocess.run([sys.executable, str(AQUI / "gravar_reel.py"), "roteiro_show.json", "show.mp4"], check=True, cwd=AQUI)
    video = AQUI / "saida" / "show.mp4"
    leg = legenda(venc, tema, proximo)
    if ensaio:
        log("ensaio: vídeo pronto, NÃO postado")
        return
    mid, link = conta.postar_reel(video, leg, log=log)
    log(f"POSTADO {mid} {link or ''}")
    for k in ids[:VAGAS]:
        e["mostrados"].append(k)
        e["fila"].pop(k, None)
    e["shows"].append({"slot": slot, "media": mid, "link": link, "quem": [v["u"] for v in venc], "tema": tema})
    e["shows"] = e["shows"][-200:]
    e["tema"] += 1


def main():
    args = set(sys.argv[1:])
    if "--diagnostico" in args:
        instagram.diagnostico()
        return
    ensaio = "--ensaio" in args
    e = ler_estado()
    conta = instagram.escolher(precisa_publicar=not ensaio)
    if not e.get("eu"):
        e["eu"] = conta.get(conta.user, fields="username").get("username")
    novos = coletar(conta, e)
    ids = ordenar(e)
    slot = "ensaio" if ensaio else show_devido(e, len(ids))
    log(f"ciclo: {novos} gritos novos, fila {len(ids)}" + (f", show {slot}" if slot else ""))
    if slot and ids:
        salvar(e)   # guarda a fila antes do vídeo (se cair no meio, não perde a coleta)
        fazer_show(conta, e, ids, slot, ensaio=ensaio)
    salvar(e)
    # fila pública (para o site mostrar a posição de cada um, sem curtidas)
    pub = [{"pos": i + 1, "u": e["fila"][k]["u"]} for i, k in enumerate(ordenar(e))]
    shows = [{"link": s.get("link"), "quem": s.get("quem", []), "tema": s.get("tema"), "slot": s.get("slot")} for s in e["shows"][-8:]][::-1]
    (AQUI / "estado" / "fila_publica.json").write_text(json.dumps({"atualizado": agora().isoformat(timespec="minutes"),
        "tema": TEMAS[e["tema"] % len(TEMAS)], "post": (e.get("post_atual") or {}).get("link"),
        "shows_horas": [[h, m] for h, m in SHOWS], "fila": pub[:200], "shows": shows}, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
