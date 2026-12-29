"""Robô da Nave AURA: lê os comentários dos posts do @comenteaura e monta a tripulação.
Quem comenta em QUALQUER post vira tripulante (ganha quarto e entra nas batalhas).
Do comentário só guardamos o @, o elemento (pedra/papel/tesoura, se escreveu), o clima (emoji) e o boneco
(comentário que é só um número de 1 a 37 escolhe o personagem; vale o mais novo).
O texto do comentário NUNCA vai para o site. Depois chama a agenda (node robo/agenda.mjs).
Uso: python3 robo/robo.py [--sem-instagram]"""
import datetime
import hashlib, json, os, re, subprocess, sys, time, unicodedata
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
ESTADO = RAIZ / "estado"
sys.path.insert(0, str(AQUI))
import instagram  # noqa: E402

DONO = "comenteaura"
DIAS = 14   # posts das últimas 2 semanas: lidos a cada ciclo (10 min)
INICIO = 1795651200   # 26/11/2026: começo da nave; quem comentou de lá para cá continua a bordo
ANTIGOS_HORAS = 6   # de quanto em quanto tempo os posts mais velhos são relidos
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


# ---------- pedido de saída ----------
# Frases da Nave (continuam valendo) e de Brasília. O comentário tem que ser SÓ o pedido (com @menção, emoji, "por favor"):
# "não quero sair do jogo" ou "ele vai sair do jogo do Flamengo" não tiram ninguém.
_SAIR = re.compile(r"(?:(?:oi|ola|eu|por favor|pfv|pf|pode|podem|quero|queria) )*"
                   r"(?:(?:sair|me tira|me tire|me tirar|me remove|me remova)|(?:tira|tire|tirar|remove|remova|remover|apaga|apague|apagar) (?:a )?minha casa) "
                   r"(?:da nave(?: aura)?|de brasilia|do jogo)(?: (?:por favor|pfv|pf|obrigad[oa]|obg|ja|agora))*")


def pediu_sair(t):
    t = unicodedata.normalize("NFD", _MENCAO.sub(" ", t.lower()))
    t = re.sub(r"[^a-z0-9]+", " ", "".join(c for c in t if not unicodedata.combining(c))).strip()
    return bool(_SAIR.fullmatch(t))


def marca(nome):
    """Só para o robô se lembrar, entre uma leitura e outra dos posts antigos, de um pedido de saída, sem escrever o nome."""
    return hashlib.sha256(nome.encode()).hexdigest()[:16]


def ja_saiu(nome, ts, saidas):
    """True se o pedido de saída é mais novo que este comentário."""
    s = saidas.get(marca(nome))
    return bool(s) and ts <= s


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


def ler_posts(conta, posts, saidas=None):
    """Comentários dos posts -> {@: resumo}. O texto fica só na memória; o resumo não tem texto nenhum.
    `saidas` {marca: hora do pedido de saída}: o que a pessoa comentou até ali não conta mais (e é atualizado aqui)."""
    reais, descartados, saidas, coments = {}, 0, {} if saidas is None else saidas, []
    for post in posts:
        if not post.get("comments_count"):
            continue
        for c in conta.comentarios(post["id"]):
            u = (c.get("username") or "").lower()
            if not u or u == DONO:
                continue
            coments.append((post, c, "@" + u, c.get("timestamp", ""), c.get("text") or ""))
            if pediu_sair(coments[-1][4]):
                m = marca("@" + u); saidas[m] = max(saidas.get(m, ""), coments[-1][3]); SAIRAM.add("@" + u)
    for post, c, nome, ts, txt in coments:
            if ja_saiu(nome, ts, saidas):   # pediu para sair: só volta com um comentário mais novo que o pedido
                continue
            if spam(txt):   # não conta para nada (nem embarca, nem XP, nem time/boneco)
                descartados += 1
                continue
            t = reais.setdefault(nome, {"nome": nome, "el": None, "humor": None, "desde": ts, "el_ts": "", "ultimo": "", "boneco_ts": "", "dias": set(), "_coment": [], "ig": {}})
            if ts: t["dias"].add(dia_brasilia(ts))   # XP: cada dia com comentário e cada post diferente comentado
            t["_coment"].append((ts, str(post["id"]), txt))
            # XP: curtidas que o comentário recebeu no Instagram (até CURTIDAS_IG_MAX por comentário)
            if c.get("id"): t["ig"][str(c["id"])] = min(int(c.get("like_count") or 0), CURTIDAS_IG_MAX)
            if boneco(txt) and ts >= t["boneco_ts"]:   # o número mais novo escolhe o personagem
                t["boneco"], t["boneco_ts"] = boneco(txt), ts
            t["desde"] = min(t["desde"], ts) if t["desde"] else ts
            if elemento(txt) and ts >= t["el_ts"]:   # o comentário mais novo com elemento manda
                t["el"], t["el_ts"] = elemento(txt), ts
            if ts >= t["ultimo"]:
                t["ultimo"], t["humor"] = ts, clima(txt)
    for t in reais.values():
        t["dias"] = sorted(d for d in t["dias"] if d)
        t["posts"] = sorted(posts_que_valem(t.pop("_coment")))
        t["ig"] = {k: v for k, v in t["ig"].items() if v > 0}
    print(f"comentários descartados (spam/ofensa/contato): {descartados}")
    return reais


SAIRAM = set()   # @ de quem pediu para sair, só na memória deste ciclo (vai para a agenda.mjs apagar as fichas)


def juntar(a, b):
    """Dois resumos da mesma pessoa (posts antigos + recentes) -> um só; o mais novo manda."""
    novo, velho = (a, b) if a["ultimo"] >= b["ultimo"] else (b, a)
    r = {**velho, **novo}
    for campo, ts in (("el", "el_ts"), ("boneco", "boneco_ts")):
        m = a if a[ts] >= b[ts] else b
        r[ts] = m[ts]
        if m.get(campo): r[campo] = m[campo]
    r["desde"] = min((x for x in (a["desde"], b["desde"]) if x), default="")
    r["dias"], r["posts"] = sorted({*a["dias"], *b["dias"]}), sorted({*a["posts"], *b["posts"]})
    r["ig"] = {k: max(a["ig"].get(k, 0), b["ig"].get(k, 0)) for k in {**a["ig"], **b["ig"]}}
    return r


def ler_antigos(conta, saidas):
    """Posts mais velhos que a janela recente: a vaga na nave não vence mais (28/12/2026). Relidos a cada
    ANTIGOS_HORAS, então quem apagar o comentário também sai. Se o Instagram falhar, vale a última leitura."""
    arq = ESTADO / "antigos.json"
    guardado = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {"lido": 0, "pessoas": {}}
    def limpas(d):   # tira quem pediu para sair e não comentou depois; devolve se mudou algo
        n = len(d); [d.pop(k) for k in [k for k, t in d.items() if ja_saiu(k, t.get("ultimo", ""), saidas)]]; return len(d) != n
    if time.time() - guardado["lido"] < ANTIGOS_HORAS * 3600:
        if limpas(guardado["pessoas"]):
            arq.write_text(json.dumps(guardado, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
        return guardado["pessoas"]
    try:
        corte = time.time() - (DIAS - 1) * 86400   # 1 dia de sobra com a janela recente: ninguém some na passagem
        posts = [p for p in conta.posts_recentes(dias=(time.time() - INICIO) / 86400) if p["_ts"] < corte]
        dos_antigos = dict(saidas)
        pessoas = ler_posts(conta, posts, dos_antigos)
        saidas.update(dos_antigos)
    except Exception as e:  # noqa: BLE001
        print(f"posts antigos falharam ({e}); uso a última leitura")
        limpas(guardado["pessoas"])
        return guardado["pessoas"]
    arq.write_text(json.dumps({"lido": int(time.time()), "posts": len(posts), "saidas": saidas, "pessoas": pessoas}, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"posts antigos relidos: {len(posts)} posts, {len(pessoas)} pessoas")
    return pessoas


def montar_tripulacao(usar_instagram=True):
    ESTADO.mkdir(exist_ok=True)
    arq = ESTADO / "tripulacao.json"
    antigo = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {"tripulantes": []}
    bloq = ler_bloqueados()
    reais, saidas = {}, {}
    if usar_instagram:
        conta = instagram.escolher()
        arq_antigos = ESTADO / "antigos.json"   # pedidos de saída feitos em posts antigos (sem nome)
        saidas = dict(json.loads(arq_antigos.read_text(encoding="utf-8")).get("saidas", {})) if arq_antigos.exists() else {}
        reais = ler_posts(conta, conta.posts_recentes(dias=DIAS), saidas)
        antigos = ler_antigos(conta, saidas)
        reais = {n: t for n, t in reais.items() if not ja_saiu(n, t["ultimo"], saidas)}
        for nome, t in antigos.items():
            reais[nome] = juntar(reais[nome], t) if nome in reais else dict(t)
    else:   # teste sem Instagram: mantém quem já estava
        for t in antigo["tripulantes"]:
            if not t.get("inicial"): reais[t["nome"]] = t
    iniciais = json.loads((ESTADO / "membros_iniciais.json").read_text(encoding="utf-8"))
    lista = sorted((t for n, t in reais.items() if n not in bloq), key=lambda t: t.get("desde", ""))
    for t in lista:
        for k in ("ultimo", "el_ts", "boneco_ts"): t.pop(k, None)
        if not t.get("ig"): t.pop("ig", None)
    lista += [{"nome": n, "el": None, "humor": None, "inicial": True} for n in iniciais if n not in reais and n not in bloq and marca(n.lower()) not in saidas]
    SAIRAM.difference_update(t["nome"] for t in lista)   # saiu e já voltou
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
    subprocess.run(["node", str(AQUI / "agenda.mjs"), str(ESTADO)], check=True, env={**os.environ, "SAIRAM": json.dumps(sorted(SAIRAM))})
    # lista pública de moradores (site, live e Roblox): estado/dados/moradores.json e jogo.json
    if subprocess.run([sys.executable, str(AQUI / "lista.py"), str(ESTADO), str(ESTADO / "dados")]).returncode:
        print("lista de moradores falhou; fica a anterior")
