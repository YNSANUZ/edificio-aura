"""Lista única de moradores para o site, a live e o jogo. Uso: lista.py <estado> <pasta de saida> [--nova]
Mesma conta e mesmo formato de time/comum/lista.py, com o que o robô precisa: hora vinda de src/horario.json,
sem apagar a numeração por engano. Lê a lista anterior da própria saída: é ela que guarda número e cenário de cada um."""
import json, sys, os, hashlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import horario

QUEDA_HORAS = 6
E, S = sys.argv[1:3]
ler = lambda p, d: json.load(open(p, encoding="utf-8")) if os.path.exists(p) else d
def gravar(p, d):   # troca de uma vez: ninguém lê arquivo pela metade
    json.dump(d, open(p + ".novo", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); os.replace(p + ".novo", p)

if not os.path.exists(f"{S}/moradores.json") and "--nova" not in sys.argv:   # sem a lista anterior todo mundo ganharia outro número
    sys.exit(f"falta {S}/moradores.json (a numeração). Se é mesmo a primeira vez, use --nova")
ant = ler(f"{S}/moradores.json", {"proximo": 1, "moradores": []}); de = {m["nome"]: m for m in ant["moradores"]}; prox = ant["proximo"]
trip = ler(f"{E}/tripulacao.json", {})["tripulantes"]; F = ler(f"{E}/fichas.json", {}); H = ler(f"{E}/historico.json", []); T = ler(f"{E}/top10.json", {"lista": []})["lista"]
h = lambda s: int(hashlib.sha256(s.encode()).hexdigest()[:12], 16); cont = {c: 0 for c in range(1, 10)}

# sumiu muita gente de uma vez (mais de 10% e de 5)? Pode ser falha de leitura do Instagram, e quem volta ganha outro número.
# Segura os sumidos por até 6 h; se continuarem sumidos, saem. Quem PEDIU para sair não é segurado.
agora = {x["nome"] for x in trip}; pediram = set(json.loads(os.environ.get("SAIRAM") or "[]"))
bloq = {"@" + l.strip().lstrip("@").lower() for l in open(f"{E}/bloqueados.txt", encoding="utf-8") if l.strip() and l[0] != "#"} if os.path.exists(f"{E}/bloqueados.txt") else set()
sumidos = [m for m in ant["moradores"] if m["nome"] not in agora]; fq = f"{S}/queda.txt"; seguros = []
if len(sumidos) > max(5, len(de) // 10):
    desde = float(open(fq).read()) if os.path.exists(fq) else time.time()
    if not os.path.exists(fq): os.makedirs(S, exist_ok=True); open(fq, "w").write(str(int(desde)))
    if time.time() - desde < QUEDA_HORAS * 3600:
        seguros = [m for m in sumidos if m["nome"] not in pediram and m["nome"].lower() not in bloq]
        print(f"ATENÇÃO: {len(sumidos)} moradores sumiram de uma vez; seguro o lugar deles por até {QUEDA_HORAS} h")
elif os.path.exists(fq): os.remove(fq)

for x in [*trip, *seguros]:
    if x["nome"] in de: cont[de[x["nome"]]["cenario"]] += 1
out = []
for x in trip:
    n = x["nome"]; a = de.get(n)
    if a: num, c = a["n"], a["cenario"]
    else:
        num = prox; prox += 1; mi = min(cont.values()); op = [k for k, v in cont.items() if v == mi]; c = op[h(n) % len(op)]; cont[c] += 1
    b = x.get("boneco") or 0; b = b if 1 <= b <= 18 else 4 if b == 27 else 1 + h(n + "b") % 18
    q = F.get(n, {}); out.append({"n": num, "nome": n, "boneco": b, "cenario": c, "ultimo": (x.get("dias") or [""])[-1],
        "f": {k: q[k] for k in ("esmagou", "esmagado", "vitorias", "batalhas", "dias", "posts", "curtidas", "bonusCurtidas", "visitas", "curtidasIg", "xpBat", "bonusSeq", "seq") if q.get(k)}})
out += seguros
sig = [y for y in H if y.get("sigma")]; quem = (sig[-1]["vencedor"] or sig[-1].get("ultimo")) if sig else None   # mesma regra do site
s = next((m for m in out if quem and m["nome"] == quem), None); hora = horario.hora_da_proxima()
os.makedirs(S, exist_ok=True)
gravar(f"{S}/moradores.json", {"versao": 1, "proximo": prox, "horaBatalha": hora, "sigma": s and s["n"], "campeao": next((m["n"] for m in out if T and m["nome"] == T[0]["nome"]), None), "moradores": out})
gravar(f"{S}/jogo.json", {"versao": 1, "horaBatalha": hora, "sigma": s and [s["n"], s["boneco"]], "moradores": [[m["n"], m["boneco"], m["cenario"]] for m in out]})
print("moradores:", len(out), cont, "sigma", s and s["n"])
