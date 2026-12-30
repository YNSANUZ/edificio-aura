"""Reel diário da Nave AURA: escolhe uma rodada oficial que já passou, grava em 1080x1920 (o próprio site,
quadro a quadro, no modo ?reel), gera a trilha (som_nave.py), junta e POSTA no @comenteaura.
Uso: python3 robo/reel.py <pasta-do-site> [--ensaio]   (--ensaio grava mas não posta)
Precisa: Chrome, ffmpeg, aiohttp, numpy. Guarda o que postou em estado/reels.json (1 por dia)."""
import asyncio, base64, functools, http.server, json, os, shutil, subprocess, sys, threading, time
from pathlib import Path
import aiohttp

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
ESTADO = RAIZ / "estado"
SAIDA = RAIZ / "saida"; SAIDA.mkdir(exist_ok=True)
QUADROS = SAIDA / "_quadros"
sys.path.insert(0, str(AQUI))
import instagram  # noqa: E402
import narracao  # noqa: E402
import horario  # noqa: E402

CHROME = os.environ.get("CHROME") or next((c for c in (r"C:\Program Files\Google\Chrome\Application\chrome.exe",
          shutil.which("google-chrome") or "", shutil.which("chromium") or "") if c and Path(c).exists()), "chrome")
EXTRA = [] if os.name == "nt" else ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"]
PORTA_WEB, PORTA_CDP, FPS = 8793, 9335, 30
hoje = time.strftime("%Y-%m-%d", time.gmtime(time.time() - 3 * 3600))   # dia em Brasília


def ler(nome, padrao):
    p = ESTADO / nome
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else padrao


def escolher_rodada():
    agenda, top = ler("agenda.json", {"rodadas": []})["rodadas"], ler("top10.json", {"lista": []})["lista"]
    agora = time.time() * 1000
    passadas = [r for r in agenda if r["inicio"] + r["duracao"] * 1000 < agora - 60e3]
    if not passadas:
        return None, top
    # ⚔️ desde 21/12/2026: o Reel é da Batalha do Sigma de hoje (hora em src/horario.json); sem ela, a regra antiga
    if any(r.get("sigma") for r in agenda):   # só a de hoje (dia de Brasília: a tentativa da noite ainda acha a do meio-dia); ainda não acabou = espera
        sigma = [r for r in passadas if r.get("sigma") and horario.dia(r["inicio"] / 1000) == hoje]
        return (max(sigma, key=lambda r: r["inicio"]) if sigma else None), top
    campeao = top[0]["nome"] if top and top[0]["vitorias"] else None
    def nota(r):
        res = r["resultado"]
        return (res.get("vencedor") == campeao and campeao is not None, sum(res["esmagadas"].values()), r["inicio"])
    return max(passadas, key=nota), top


def servidor(pasta):
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(pasta))
    h.log_message = lambda *a, **k: None
    s = http.server.ThreadingHTTPServer(("127.0.0.1", PORTA_WEB), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


async def gravar(url):
    shutil.rmtree(QUADROS, ignore_errors=True); QUADROS.mkdir(parents=True)
    shutil.rmtree(SAIDA / '_chrome', ignore_errors=True)   # perfil limpo: nunca usa site velho do cache
    proc = subprocess.Popen([CHROME, "--headless=new", f"--remote-debugging-port={PORTA_CDP}", f"--user-data-dir={SAIDA / '_chrome'}",
                             "--no-first-run", "--hide-scrollbars", "--mute-audio", "--window-size=540,960",
                             "--enable-webgl", "--ignore-gpu-blocklist", *EXTRA, "about:blank"])
    try:
        async with aiohttp.ClientSession() as sess:
            for _ in range(60):
                try:
                    async with sess.get(f"http://127.0.0.1:{PORTA_CDP}/json/list") as r:
                        alvos = [t for t in await r.json() if t["type"] == "page"]
                        if alvos: break
                except Exception:
                    pass
                await asyncio.sleep(.3)
            async with sess.ws_connect(alvos[0]["webSocketDebuggerUrl"], max_msg_size=0) as ws:
                nid = 0

                async def cmd(method, **params):
                    nonlocal nid
                    nid += 1; meu = nid
                    await ws.send_json({"id": meu, "method": method, "params": params})
                    async for msg in ws:
                        d = json.loads(msg.data)
                        if d.get("id") == meu:
                            if "error" in d: raise RuntimeError(f"{method}: {d['error']}")
                            return d.get("result")

                async def js(expr):
                    r = await cmd("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
                    if r.get("exceptionDetails"):
                        raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", r["exceptionDetails"]))
                    return r["result"].get("value")

                await cmd("Page.enable")
                await cmd("Emulation.setDeviceMetricsOverride", width=540, height=960, deviceScaleFactor=2, mobile=False)
                await cmd("Page.navigate", url=url)
                for _ in range(300):
                    await asyncio.sleep(.5)
                    try:
                        if await js("window.pronto === true"): break
                        erro = await js("window.erroReel || ''")
                        if erro: raise RuntimeError(erro)
                    except RuntimeError:
                        raise
                    except Exception:
                        pass
                else:
                    raise RuntimeError("a cena não carregou")
                total, eventos = await js("window.TOTAL"), await js("window.EVENTOS")
                n = int(total * FPS); t0 = time.time()
                for f in range(n):
                    await js(f"window.renderAt({f / FPS:.5f}); new Promise(r => requestAnimationFrame(() => r(1)))")
                    shot = await cmd("Page.captureScreenshot", format="jpeg", quality=96)
                    (QUADROS / f"{f:05d}.jpg").write_bytes(base64.b64decode(shot["data"]))
                    if f % 150 == 0:
                        print(f"  quadro {f}/{n}  ({time.time() - t0:.0f}s)", flush=True)
                return total, eventos
    finally:
        proc.terminate()


def campeao_de(rodada, top):
    if rodada.get("sigma"):   # quem venceu a Batalha do Sigma (o que mais esmagou; se ninguém, o último de pé)
        return rodada["resultado"].get("vencedor") or rodada["resultado"].get("ultimo")
    return top[0]["nome"] if top and top[0]["vitorias"] else rodada["resultado"].get("vencedor")


def legenda(rodada, top):
    campeao = campeao_de(rodada, top)
    if rodada.get("sigma"):
        res, n = rodada["resultado"], sum(1 for i in rodada["inscritos"] if i.get("nome"))
        linhas = [f"👑 Como {campeao} virou o Sigma do dia" if campeao else "⚔️ A Batalha do Sigma de hoje",
                  "", f"⚔️ {n} tripulantes no convés da NAVE AURA, no pedra, papel e tesoura. Quem vence vira o Sigma do dia: o boneco gigante ao lado da nave até a próxima batalha."]
        if campeao and res.get("esmagadas", {}).get(campeao):
            linhas.append(f"💥 {campeao} esmagou {res['esmagadas'][campeao]}.")
        mais = sorted(res.get("esmagadas", {}).items(), key=lambda x: -x[1])[:10]   # 10 marcados (pedido do Bruno); o Instagram aceita até 20 @ por legenda
        if len(mais) > 1:
            linhas += ["", "🔥 Quem mais esmagou:"] + [f"{['🥇', '🥈', '🥉'][i] if i < 3 else f'{i + 1}º'} {nm} · {e}" for i, (nm, e) in enumerate(mais)]
        linhas += ["", "🚀 Quer participar? Comente AURA e venha fazer parte dessa nave! Cada jogador tem seu quarto na nave 🪟",
                   "Escreva pedra, papel ou tesoura no comentário para escolher o seu time.",
                   f"⚔️ Batalha do Sigma todo dia {horario.texto_hora()} · 🏁 corrida ao vivo o dia inteiro: nexo.yt", "",
                   "#NaveAura #comenteaura #pedrapapeltesoura"]
        return "\n".join(linhas)
    linhas = [f"👑 {campeao} é o campeão do dia na NAVE AURA!" if campeao else "⚔️ Mais uma batalha na NAVE AURA!"]
    if top:
        linhas += ["", "🏆 TOP 5 da batalha ao vivo:"]
        for i, x in enumerate(top[:5]):
            marca = ["👑", "🥈", "🥉", "4º", "5º"][i]
            linhas.append(f"{marca} {x['nome']} · {x['vitorias']} {'vitória' if x['vitorias'] == 1 else 'vitórias'} · {x['esmagadas']} esmagadas")
    linhas += ["", "🚀 Quer participar? Comente AURA e venha fazer parte dessa nave! Cada jogador tem seu quarto na nave 🪟",
               "Escreva pedra, papel ou tesoura no comentário para escolher o seu time.",
               "", "🔴 Batalha ao vivo: nexo.yt", "",
               "#NaveAura #comenteaura #pedrapapeltesoura"]
    return "\n".join(linhas)


TAG = f"reel-{hoje}"


def endereco_publico(arquivo):
    """Põe o vídeo num "release" temporário do repositório (só no GitHub Actions) e devolve o endereço público."""
    repo = os.environ.get("GITHUB_REPOSITORY")
    if not repo or not shutil.which("gh"):
        return None
    apagar_endereco()
    r = subprocess.run(["gh", "release", "create", TAG, str(arquivo), "-R", repo, "--title", f"Reel {hoje} (temporário)", "--notes", "Vídeo temporário para o envio ao Instagram; apagado em seguida."],
                       capture_output=True, text=True)
    if r.returncode:
        print("não consegui criar o endereço público:", r.stderr[-300:]); return None
    return f"https://github.com/{repo}/releases/download/{TAG}/{Path(arquivo).name}"


def apagar_endereco():
    repo = os.environ.get("GITHUB_REPOSITORY")
    if repo and shutil.which("gh"):
        subprocess.run(["gh", "release", "delete", TAG, "-R", repo, "--yes", "--cleanup-tag"], capture_output=True)


def esperar_meio_dia():
    """Se ficou pronto de manhã (entre 9h e 12h, Brasília), segura o envio até 12h00."""
    br = time.gmtime(time.time() - 3 * 3600)
    falta = 12 * 3600 - (br.tm_hour * 3600 + br.tm_min * 60 + br.tm_sec)
    if 0 < falta <= 3 * 3600:
        print(f"esperando o meio-dia para postar ({falta // 60} min)", flush=True)
        time.sleep(falta)


def main():
    site = Path(sys.argv[1]).resolve()
    if (site / "gravacao" / "index.html").exists():   # desde 29/12/2026 a página principal é outra; o Reel grava a página antiga, guardada aqui
        site = site / "gravacao"
    ensaio = "--ensaio" in sys.argv
    feitos = ler("reels.json", [])
    rodada, top = escolher_rodada()
    if not rodada:
        print("nenhuma rodada terminada para gravar"); return
    # 1 por dia; desde 21/12/2026 o que conta é o da Batalha do Sigma (o do meio-dia de 21/12 não bloqueia o da noite)
    if not ensaio and any(r["dia"] == hoje and (r.get("sigma") or not rodada.get("sigma")) for r in feitos):
        print("o Reel de hoje já foi postado"); return
    # o site lê os dados do robô desta pasta
    shutil.rmtree(site / "estado", ignore_errors=True); shutil.copytree(ESTADO, site / "estado")
    s = servidor(site)
    try:
        total, eventos = asyncio.run(gravar(f"http://127.0.0.1:{PORTA_WEB}/?reel={rodada['id']}&dados=/estado"))
    finally:
        s.shutdown()
    voz = narracao.montar(eventos, total, campeao_de(rodada, top), rodada["resultado"].get("elementoVencedor"), SAIDA)
    print("narração:", [round(v["t"], 1) for v in voz])
    (SAIDA / "_eventos.json").write_text(json.dumps({"total": total, "eventos": eventos, "voz": voz}), encoding="utf-8")
    subprocess.run([sys.executable, str(AQUI / "som_nave.py"), str(SAIDA / "_eventos.json"), str(SAIDA / "_som.wav")], check=True)
    final = SAIDA / f"nave_{hoje}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(QUADROS / "%05d.jpg"), "-i", str(SAIDA / "_som.wav"),
                    "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv", "-g", "60", "-c:v", "libx264", "-profile:v", "high", "-level", "4.2", "-crf", "17", "-maxrate", "12M", "-bufsize", "24M", "-preset", "slow", "-tune", "animation", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
                    "-shortest", "-movflags", "+faststart", str(final)], check=True)
    print("vídeo pronto:", final, f"({total:.1f}s)")
    texto = legenda(rodada, top)
    print(texto)
    if ensaio:
        return
    if not rodada.get("sigma"):
        esperar_meio_dia()
    conta = instagram.escolher(precisa_publicar=True)
    try:
        mid, link = conta.postar_reel(final, texto, tentativas=3)
    except Exception as e:   # o Instagram recusa alguns arquivos grandes: manda uma cópia mais leve (ainda nítida)
        print("versão em qualidade máxima recusada:", e)
        leve = SAIDA / f"nave_{hoje}_leve.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(final), "-c:v", "libx264", "-profile:v", "high", "-level", "4.2",
                        "-pix_fmt", "yuv420p", "-color_range", "tv", "-g", "60", "-crf", "18", "-maxrate", "8M", "-bufsize", "16M", "-preset", "slow", "-tune", "animation",
                        "-c:a", "copy", "-movflags", "+faststart", str(leve)], check=True)
        print("tentando a versão leve:", leve.stat().st_size // 1024, "KB")
        try:
            mid, link = conta.postar_reel(leve, texto, tentativas=3)
        except Exception as e2:   # último caminho: o Instagram baixa o vídeo (qualidade máxima) de um endereço público temporário
            print("versão leve recusada:", e2)
            url = endereco_publico(final)
            if not url:
                raise
            try:
                mid, link = conta.postar_reel_url(url, texto)
            finally:
                apagar_endereco()
    feitos.append({"dia": hoje, "rodada": rodada["id"], "media": mid, "link": link, **({"sigma": True} if rodada.get("sigma") else {})})
    (ESTADO / "reels.json").write_text(json.dumps(feitos[-60:], ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print("postado:", link)


if __name__ == "__main__":
    main()
