"""Grava o Reel do Palco do Grito quadro a quadro (30 fps, 1080x1920) e junta com o som.
Uso: python gravar_reel.py            -> saida/palco_do_grito.mp4
Precisa: Chrome instalado, ffmpeg no PATH, aiohttp, numpy.
"""
import asyncio, base64, functools, http.server, json, os, shutil, subprocess, sys, threading, time
from pathlib import Path
import aiohttp

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI / "saida"; SAIDA.mkdir(exist_ok=True)
QUADROS = SAIDA / "_quadros"
CHROME = os.environ.get("CHROME") or next((c for c in (r"C:\Program Files\Google\Chrome\Application\chrome.exe",
          shutil.which("google-chrome") or "", shutil.which("chromium") or "") if c and Path(c).exists()), "chrome")
EXTRA = [] if os.name == "nt" else ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"]
PORTA_WEB, PORTA_CDP, FPS = 8792, 9334, 30


def servidor():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(AQUI))
    h.log_message = lambda *a, **k: None
    s = http.server.ThreadingHTTPServer(("127.0.0.1", PORTA_WEB), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


async def gravar():
    shutil.rmtree(QUADROS, ignore_errors=True); QUADROS.mkdir(parents=True)
    perfil = SAIDA / "_chrome"
    proc = subprocess.Popen([CHROME, "--headless=new", f"--remote-debugging-port={PORTA_CDP}", f"--user-data-dir={perfil}",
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
                            return d.get("result")

                async def js(expr):
                    r = await cmd("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
                    if r.get("exceptionDetails"):
                        raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description", r["exceptionDetails"]))
                    return r["result"].get("value")

                await cmd("Page.enable")
                await cmd("Page.navigate", url=f"http://127.0.0.1:{PORTA_WEB}/palco.html?gravar")
                for _ in range(100):
                    await asyncio.sleep(.3)
                    try:
                        if await js("window.pronto === true"): break
                    except Exception:
                        pass
                else:
                    raise RuntimeError("a cena não carregou")
                total = await js("window.TOTAL")
                n = int(total * FPS)
                t0 = time.time()
                for f in range(n):
                    b64 = await js(f"window.renderAt({f / FPS:.5f})")
                    (QUADROS / f"{f:05d}.jpg").write_bytes(base64.b64decode(b64))
                    if f % 90 == 0:
                        print(f"  quadro {f}/{n}  ({time.time() - t0:.0f}s)", flush=True)
                return total
    finally:
        proc.terminate()


def main():
    subprocess.run([sys.executable, str(AQUI / "preparar.py"), *sys.argv[1:2]], check=True)   # vozes + tempo de cada grito
    s = servidor()
    try:
        total = asyncio.run(gravar())
    finally:
        s.shutdown()
    video = SAIDA / "_video.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(QUADROS / "%05d.jpg"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium", str(video)], check=True)
    subprocess.run([sys.executable, str(AQUI / "som.py")], check=True)
    final = SAIDA / (sys.argv[2] if len(sys.argv) > 2 else "palco_do_grito.mp4")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-i", str(SAIDA / "_som.wav"),
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(final)], check=True)
    print("pronto:", final, f"({total:.1f}s)")


if __name__ == "__main__":
    main()
