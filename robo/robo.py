"""Robô da Nave AURA: lê os comentários dos posts do @comenteaura e monta a tripulação.
Quem comenta em QUALQUER post vira tripulante (ganha quarto e entra nas batalhas).
Do comentário só guardamos o @, o elemento (pedra/papel/tesoura, se escreveu), o clima (emoji) e o boneco
(comentário que é só um número de 1 a 37 escolhe o personagem; vale o mais novo).
O texto do comentário NUNCA vai para o site. Depois chama a agenda (node robo/agenda.mjs).
Uso: python3 robo/robo.py [--sem-instagram]"""
import datetime
import json, re, subprocess, sys, time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
ESTADO = RAIZ / "estado"
sys.path.insert(0, str(AQUI))
import instagram  # noqa: E402

DONO = "comenteaura"
DIAS = 14   # comentários dos posts das últimas 2 semanas
CURTIDAS_IG_MAX = 50   # curtidas de um comentário que valem XP (teto contra curtida comprada)


def elemento(t):
    t = t.lower()
    if re.search(r"🪨|\bpedra\b", t): return "pedra"
    if re.search(r"📄|📃|🧻|\bpapel\b", t): return "papel"
    if re.search(r"✂|\btesoura\b", t): return "tesoura"
    return None


BONECOS = 37   # personagens 1..37 (public/models/kenney, ordem de src/cena.ts)


def boneco(t):
    """Comentário que é SÓ um número de 1 a 37 (ou com emojis 1️⃣..9️⃣, ex.: 3️⃣7️⃣) escolhe o boneco."""
    t = re.sub(r"[\s\u200d\ufe0f\u20e3.!]", "", t)
    return int(t) if re.fullmatch(r"[1-9]|[12][0-9]|3[0-7]", t) and 1 <= int(t) <= BONECOS else None


# ---------- contra spam ----------
POSTS_POR_DIA = 5   # posts diferentes que valem XP no mesmo dia (+100 cada)
_LINK = re.compile(r"https?://|www\.|\b[\w-]+\.(com|net|org|br|me|ly|io|link|site|shop|store|xyz|app|gg|tv|co)\b|bit\.ly|wa\.me|t\.me", re.I)
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
_FONE = re.compile(r"(\+?\d[\d\s().-]{8,}\d)")
_MENCAO = re.compile(r"@[\w.]+")
_OFENSA = re.compile(r"\b(porra|caralh\w*|merda|puta\w*|put[oa]|fdp|vtnc|vsf|foda-?se|fod[ae]r?|buceta|pau no cu|cu\b|arrombad\w*|viad\w*|bicha|corno|otari\w*|babaca|imbecil|idiota|retardad\w*|vagabund\w*|piranha|safad\w*|nazis\w*|macac[oa]s?|estupr\w*|suic[ií]d\w*|se mat[ae]|pedof\w*|nude\w*|porn\w*|xvideos|onlyfans|privacy)\b", re.I)


def spam(t):
    """Comentário que não conta: link, e-mail, telefone/contato, 4+ menções ou ofensa/tema pesado."""
    if _LINK.search(t) or _EMAIL.search(t): return True
    if any(len(re.sub(r"\D", "", m)) >= 9 for m in _FONE.findall(_MENCAO.sub(" ", t))): return True   # @usuario123456789 não é telefone
    if len(_MENCAO.findall(t)) >= 4: return True
    return bool(_OFENSA.search(t))


def texto_base(t):
    """Texto sem emoji, pontuação e espaços repetidos (para achar copiar-e-colar)."""
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", "", t.lower())).strip()


def posts_que_valem(coments):
    """[(ts, post, texto)] -> posts que valem XP: até POSTS_POR_DIA por dia; o mesmo texto em vários posts no mesmo dia vale 1."""
    vale, por_dia = set(), {}
    for ts, post, txt in sorted(coments):
        d = dia_brasilia(ts) if ts else ""
        dia = por_dia.setdefault(d, {"posts": set(), "textos": set()})
        if post in vale or post in dia["posts"]: continue
        base = texto_base(txt)
        if base and base in dia["textos"]: continue   # copiar e colar
        if len(dia["posts"]) >= POSTS_POR_DIA: continue
        dia["posts"].add(post); dia["textos"].add(base); vale.add(post)
    return vale


def dia_brasilia(ts):
    """'2026-12-12T18:00:00+0000' -> '2026-12-12' no horário de Brasília (UTC-3)."""
    try:
        d = datetime.datetime.strptime(ts[:19], "%Y-%m-%dT%H:%M:%S") - datetime.timedelta(hours=3)
        return d.strftime("%Y-%m-%d")
    except ValueError:
        return ""


def clima(t):
    t = t.lower()
    regras = [("bravo", r"😡|🤬|😠|raiva|[óo]dio|que saco|irritad"), ("chorando", r"😭|😢|😿|triste|chorar|chorando"),
              ("bocejo", r"😴|🥱|cansad|sono|exaust"), ("rindo", r"😂|🤣|k{3,}|haha|rs{2,}"), ("calor", r"🥵|calor|quente"),
              ("fa", r"🤩|😍|amo|lind"), ("chocado", r"🤯|chocad|mds|meu deus")]
    for nome, rx in regras:
        if re.search(rx, t): return nome
    return None


def ler_bloqueados():
    arq = ESTADO / "bloqueados.txt"   # quem pediu SAIR DA NAVE: 1 @ por linha
    if not arq.exists():
        return set()
    return {"@" + l.strip().lstrip("@").lower() for l in arq.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")}


def montar_tripulacao(usar_instagram=True):
    ESTADO.mkdir(exist_ok=True)
    arq = ESTADO / "tripulacao.json"
    antigo = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {"tripulantes": []}
    bloq = ler_bloqueados()
    reais = {}
    if usar_instagram:
        conta = instagram.escolher()
        descartados = 0
        for post in conta.posts_recentes(dias=DIAS):
            if not post.get("comments_count"):
                continue
            for c in conta.comentarios(post["id"]):
                u = (c.get("username") or "").lower()
                if not u or u == DONO:
                    continue
                nome, ts, txt = "@" + u, c.get("timestamp", ""), c.get("text") or ""
                if spam(txt):   # não conta para nada (nem embarca, nem XP, nem time/boneco)
                    descartados += 1
                    continue
                t = reais.setdefault(nome, {"nome": nome, "el": None, "humor": None, "desde": ts, "_ultimo": "", "_boneco_ts": "", "_dias": set(), "_coment": [], "_ig": {}})
                if ts: t["_dias"].add(dia_brasilia(ts))   # XP: cada dia com comentário e cada post diferente comentado
                t["_coment"].append((ts, str(post["id"]), txt))
                t["_post_ts"] = max(t.get("_post_ts", 0), post.get("_ts", 0))   # a vaga vale até o post mais novo comentado sair da janela
                # XP: curtidas que o comentário recebeu no Instagram (até CURTIDAS_IG_MAX por comentário)
                if c.get("id"): t["_ig"][str(c["id"])] = min(int(c.get("like_count") or 0), CURTIDAS_IG_MAX)
                if boneco(txt) and ts >= t["_boneco_ts"]:   # o número mais novo escolhe o personagem
                    t["boneco"], t["_boneco_ts"] = boneco(txt), ts
                t["desde"] = min(t["desde"], ts) if t["desde"] else ts
                if ts >= t["_ultimo"]:   # o comentário mais novo manda (elemento e clima)
                    t["_ultimo"] = ts
                    t["humor"] = clima(txt)
                    if elemento(txt): t["el"] = elemento(txt)
                elif not t["el"] and elemento(txt):
                    t["el"] = elemento(txt)
        print(f"comentários descartados (spam/ofensa/contato): {descartados}")
    else:   # teste sem Instagram: mantém quem já estava
        for t in antigo["tripulantes"]:
            if not t.get("inicial"): reais[t["nome"]] = t
    iniciais = json.loads((ESTADO / "membros_iniciais.json").read_text(encoding="utf-8"))
    lista = sorted((t for n, t in reais.items() if n not in bloq), key=lambda t: t.get("desde", ""))
    for t in lista:
        t.pop("_ultimo", None); t.pop("_boneco_ts", None)
        if "_dias" in t: t["dias"] = sorted(d for d in t.pop("_dias") if d)
        if "_coment" in t: t["posts"] = sorted(posts_que_valem(t.pop("_coment")))
        if t.get("_post_ts"): t["vence"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t.pop("_post_ts") + DIAS * 86400))
        t.pop("_post_ts", None)
        if "_ig" in t:
            ig = {k: v for k, v in t.pop("_ig").items() if v > 0}
            if ig: t["ig"] = ig
    lista += [{"nome": n, "el": None, "humor": None, "inicial": True} for n in iniciais if n not in reais and n not in bloq]
    arq.write_text(json.dumps({"atualizado": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "tripulantes": lista},
                              ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"tripulação: {len(lista)} ({len(lista) - sum(1 for t in lista if t.get('inicial'))} comentaram)")


def anotar_saude(erro=None):
    """estado/saude.json: último ciclo, último erro e quando vence o acesso ao Instagram (sem segredos)."""
    arq = ESTADO / "saude.json"
    d = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {}
    agora = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    d["ultimo_ciclo"] = agora
    if erro:
        d["ultimo_erro"] = {"quando": agora, "erro": str(erro)[:300]}
    if d.get("token_conferido", "")[:10] != agora[:10]:   # confere a validade 1x por dia
        try:
            c = instagram.escolher()
            d["token"] = {"qual": c.nome, **instagram.validade(c)}
        except Exception as e:  # noqa: BLE001
            d["token"] = {"erro": str(e)[:300]}
        d["token_conferido"] = agora
    arq.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    erro = None
    try:
        montar_tripulacao(usar_instagram="--sem-instagram" not in sys.argv)
    except instagram.ErroIG as e:
        erro = e
        print(f"Instagram falhou ({e}); sigo com a tripulação que já tinha")
    if "--sem-instagram" not in sys.argv:
        anotar_saude(erro)
    subprocess.run(["node", str(AQUI / "agenda.mjs"), str(ESTADO)], check=True)
