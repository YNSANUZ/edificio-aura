"""Som do Reel do Palco do Grito, sincronizado com roteiro.json:
trilha (musica.mp3, abaixa durante os gritos) + voz real lendo o grito (preparar.py) com efeito de megafone
+ plateia (uuuh / risadas / palmas) + passos, impacto e whoosh. Saída: saida/_som.wav
"""
import json, subprocess, wave
from pathlib import Path
import numpy as np

AQUI = Path(__file__).resolve().parent
SR = 44100
R = json.loads((AQUI / "roteiro_calc.json").read_text(encoding="utf-8"))
T = R["tempos"]; N = len(R["vencedores"])
T_SHOW = T["intro"] + T["fila"]
SAI = T["vez"] - T["andar"] - T["grito"]
G = [v.get("grito", T["grito"]) for v in R["vencedores"]]
INI = []; _a = T_SHOW
for g in G: INI.append(_a); _a += T["andar"] + g + SAI
FIM_SHOW = _a
TOTAL = FIM_SHOW + T["final"]
L = int(TOTAL * SR) + SR
mix = np.zeros(L); voz = np.zeros(L)
rng = np.random.default_rng(42)


def por(buf, t, x, g=1.0):
    i = int(t * SR); j = min(L, i + len(x))
    if j > i: buf[i:j] += x[: j - i] * g


def env(n, a=.01, r=.03):
    e = np.ones(n); na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e


def ruido_colorido(n, lo, hi):
    """ruído só entre lo e hi Hz (via FFT)."""
    X = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR)
    X[(f < lo) | (f > hi)] = 0; y = np.fft.irfft(X, n); return y / (np.abs(y).max() + 1e-9)


FORM = {"a": (850, 1350), "e": (520, 1950), "i": (330, 2400), "o": (540, 950), "u": (380, 820)}


def plateia_uuu(t0, dur, vog="u"):
    n = int(dur * SR); y = np.zeros(n)
    for _ in range(26):
        f0 = rng.uniform(120, 300); atraso = rng.uniform(0, .35); m = n - int(atraso * SR)
        tt = np.arange(m) / SR
        f = f0 * (1 + .04 * np.sin(2 * np.pi * rng.uniform(4, 6) * tt)) * (1 - .12 * tt / dur)
        fase = 2 * np.pi * np.cumsum(f) / SR
        F1, F2 = FORM[vog]; v = np.zeros(m)
        for k in range(1, 12):
            h = k * f0; v += (np.exp(-((h - F1) / 220) ** 2) + .5 * np.exp(-((h - F2) / 300) ** 2) + .03) / k ** .4 * np.sin(k * fase)
        e = np.sin(np.pi * np.clip(tt / (dur - atraso), 0, 1)) ** 1.3
        y[int(atraso * SR):] += v * e
    por(mix, t0, y / (np.abs(y).max() + 1e-9), .5)


def risadas(t0, dur):
    n = int(dur * SR); y = np.zeros(n)
    for _ in range(14):
        f0 = rng.uniform(170, 380); atraso = rng.uniform(0, .4); m = n - int(atraso * SR); tt = np.arange(m) / SR
        ritmo = rng.uniform(5.5, 7.5)
        pulsos = np.clip(np.sin(2 * np.pi * ritmo * tt), 0, 1) ** 2
        fase = 2 * np.pi * np.cumsum(f0 * (1 - .25 * tt / dur)) / SR
        v = np.zeros(m)
        for k in range(1, 10):
            h = k * f0; v += (np.exp(-((h - 900) / 260) ** 2) + .6 * np.exp(-((h - 1400) / 350) ** 2) + .03) / k ** .3 * np.sin(k * fase)
        e = np.exp(-tt * rng.uniform(.6, 1.2)) * np.clip(tt * 8, 0, 1)
        y[int(atraso * SR):] += v * pulsos * e
    y += ruido_colorido(n, 800, 4000) * .15 * np.exp(-np.arange(n) / SR)
    por(mix, t0, y / (np.abs(y).max() + 1e-9), .45)


def palmas(t0, dur, dens=260):
    n = int(dur * SR); y = np.zeros(n)
    clap = ruido_colorido(int(.03 * SR), 900, 6000) * np.exp(-np.arange(int(.03 * SR)) / SR / .006)
    for _ in range(int(dens * dur)):
        i = int(rng.uniform(0, dur - .04) * SR); y[i:i + len(clap)] += clap * rng.uniform(.3, 1)
    tt = np.arange(n) / SR; y *= np.clip(tt / .15, 0, 1) * np.clip((dur - tt) / .5, 0, 1)
    por(mix, t0, y / (np.abs(y).max() + 1e-9), .35)


def impacto(t0, g=.9):
    n = int(.6 * SR); tt = np.arange(n) / SR
    y = np.sin(2 * np.pi * np.cumsum(90 * np.exp(-tt * 6) + 38) / SR) * np.exp(-tt * 5)
    y += ruido_colorido(n, 60, 2500) * np.exp(-tt * 30) * .5
    por(mix, t0, y, g)


def whoosh(t0, dur=1.2):
    n = int(dur * SR); tt = np.arange(n) / SR
    y = ruido_colorido(n, 300, 5000) * np.sin(np.pi * tt / dur) ** 2
    y += np.sin(2 * np.pi * np.cumsum(200 + 900 * tt / dur) / SR) * .15 * np.sin(np.pi * tt / dur)
    por(mix, t0, y, .35)


def passo(t0):
    n = int(.05 * SR); y = ruido_colorido(n, 150, 1800) * np.exp(-np.arange(n) / SR / .012); por(mix, t0, y, .3)


def ding(t0):
    n = int(.9 * SR); tt = np.arange(n) / SR
    y = (np.sin(2 * np.pi * 1320 * tt) + .5 * np.sin(2 * np.pi * 1980 * tt)) * np.exp(-tt * 4)
    por(mix, t0, y, .25)


# ---------- linha do tempo (igual ao palco.js) ----------
whoosh(0.0, 1.6)
impacto(T["intro"] - .25, .6)
palmas(.6, 1.6, 120)
def ler_voz(arq):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(arq), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    nz = np.nonzero(np.abs(x) > .01)[0]
    if len(nz): x = x[max(0, nz[0] - 200): nz[-1] + 2000]      # corta silêncio do começo/fim
    x = x / (np.abs(x).max() + 1e-9)
    # "megafone": tira grave, realça médio e satura um pouco
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR)
    X *= np.clip((f - 180) / 250, 0, 1) * (1 + .8 * np.exp(-((f - 2200) / 1200) ** 2))
    x = np.fft.irfft(X, len(x)); x = np.tanh(x / (np.abs(x).max() + 1e-9) * 2.2)
    return x / (np.abs(x).max() + 1e-9)


for i, v in enumerate(R["vencedores"]):
    t0 = INI[i]
    for k in range(5):
        passo(t0 + .1 + k * .2)
    ts = t0 + T["andar"]
    impacto(ts, .8)
    por(voz, ts + .25, ler_voz(AQUI / "saida" / v["voz"]))
    fala_fim = ts + .25 + v["voz_dur"]
    if i % 2 == 0:
        plateia_uuu(fala_fim - .2, 1.8, "u")
    else:
        risadas(fala_fim - .2, 1.8)
    palmas(ts + G[i] - .1, 1.0, 200)
tf = FIM_SHOW
impacto(tf, .7); palmas(tf, T["final"] - .2, 300); ding(tf + .55)

# eco leve na voz (efeito de "grito no ginásio")
eco = np.zeros_like(voz); d = int(.11 * SR); eco[d:] = voz[:-d] * .28; d2 = int(.23 * SR); eco[d2:] += voz[:-d2] * .12
voz = voz + eco

# ---------- trilha ----------
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(AQUI / "musica.mp3"), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                     capture_output=True, check=True).stdout
mus = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
if len(mus) < L: mus = np.tile(mus, L // len(mus) + 1)
mus = mus[:L] / (np.abs(mus[:L]).max() + 1e-9)
duck = np.ones(L)
for i in range(N):
    a = int((INI[i] + T["andar"] - .05) * SR); b = int((INI[i] + T["andar"] + G[i]) * SR)
    duck[a:b] = .22
k = int(.08 * SR); duck = np.convolve(duck, np.ones(k) / k, mode="same")
fim = int(TOTAL * SR); fade = np.ones(L); fade[fim - int(1.2 * SR):fim] = np.linspace(1, 0, int(1.2 * SR)); fade[fim:] = 0
saida = mus * .32 * duck * fade + mix * .55 + voz * .95
saida = np.tanh(saida * 1.1) * .92
saida = saida[:fim]
pcm = (np.clip(saida, -1, 1) * 32767).astype(np.int16)
dest = AQUI / "saida" / "_som.wav"; dest.parent.mkdir(exist_ok=True)
with wave.open(str(dest), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("som:", dest, f"{TOTAL:.1f}s")
