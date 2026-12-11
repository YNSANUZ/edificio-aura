"""Trilha do Reel da Nave AURA, gerada aqui mesmo (sem música de terceiros).
Batida animada 112 bpm + baixo + arpejo, um "POF" em cada esmagada, sirene no mata-mata e fanfarra no fim.
Uso: python3 som_nave.py eventos.json saida.wav   (eventos.json = {"total": s, "eventos": [{"t": s, "tipo": ...}]})"""
import json, sys, wave
import numpy as np

SR = 44100
d = json.loads(open(sys.argv[1], encoding="utf-8").read())
TOTAL = float(d["total"]); N = int((TOTAL + 1) * SR)
mix = np.zeros(N)
musica = np.zeros(N)
rng = np.random.default_rng(7)


def por(t, x, g=1.0, buf=None):
    buf = mix if buf is None else buf
    i = max(0, int(t * SR)); j = min(N, i + len(x))
    if j > i: buf[i:j] += x[: j - i] * g


def tom(f, dur, forma="seno", a=.005, r=.08):
    n = int(dur * SR); t = np.arange(n) / SR
    if forma == "seno": x = np.sin(2 * np.pi * f * t)
    elif forma == "quadrada": x = np.sign(np.sin(2 * np.pi * f * t)) * .6
    else: x = 2 * ((f * t) % 1) - 1   # serra
    e = np.ones(n); na, nr = int(a * SR), int(r * SR)
    e[:na] = np.linspace(0, 1, na) if na else 1
    if nr and nr < n: e[-nr:] *= np.linspace(1, 0, nr)
    return x * e


def bumbo():
    n = int(.25 * SR); t = np.arange(n) / SR
    return np.sin(2 * np.pi * (50 + 90 * np.exp(-t * 30)) * t) * np.exp(-t * 14)


def chimbal():
    n = int(.05 * SR); return rng.uniform(-1, 1, n) * np.exp(-np.arange(n) / SR * 90) * .35


def caixa():
    n = int(.18 * SR); t = np.arange(n) / SR
    return (rng.uniform(-1, 1, n) * .7 + np.sin(2 * np.pi * 190 * t) * .5) * np.exp(-t * 22)


# música de fundo: Dó - Lá menor - Fá - Sol, até o cartão final
BPM = 112; B = 60 / BPM
acordes = [(130.81, [261.63, 329.63, 392.0]), (110.0, [220.0, 261.63, 329.63]), (87.31, [174.61, 220.0, 261.63]), (98.0, [196.0, 246.94, 293.66])]
fim_musica = TOTAL
t = 0.0; compasso = 0
while t < fim_musica:
    raiz, notas = acordes[compasso % 4]
    for b in range(4):
        tb = t + b * B
        por(tb, bumbo(), .55 if b in (0, 2) else .35, musica)
        if b in (1, 3): por(tb, caixa(), .28, musica)
        por(tb, chimbal(), .5, musica); por(tb + B / 2, chimbal(), .35, musica)
        por(tb, tom(raiz, B * .9, "serra", r=.05), .10, musica)
        for k in range(4):   # arpejo em semicolcheias
            por(tb + k * B / 4, tom(notas[(b * 4 + k) % 3] * 2, B / 4 * .9, "quadrada", r=.03), .045, musica)
    t += 4 * B; compasso += 1

# trilha escolhida (robo/trilha_nave.flac) no lugar da batida gerada, no mesmo volume
from pathlib import Path
import subprocess
TRILHA = Path(__file__).resolve().parent / "trilha_nave.flac"
if TRILHA.exists():
    bruto = subprocess.run(["ffmpeg", "-v", "error", "-i", str(TRILHA), "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
                           capture_output=True, check=True).stdout
    x = np.frombuffer(bruto, dtype=np.int16).astype(float) / 32768
    x = np.tile(x, int(np.ceil(N / len(x))))[:N]          # repete se o vídeo for maior que a música
    alvo = np.sqrt(np.mean(musica[: int(TOTAL * SR)] ** 2)) * 1.15
    musica = x / (np.sqrt(np.mean(x[: int(TOTAL * SR)] ** 2)) + 1e-9) * alvo
    print("trilha:", TRILHA.name)

for e in d["eventos"]:
    if e["tipo"] == "pof":   # pulo (assobio subindo) + POF
        n = int(.12 * SR); tt = np.arange(n) / SR
        por(e["t"] - .12, np.sin(2 * np.pi * (500 + 2500 * tt / .12) * tt) * np.linspace(.2, 1, n) * .25)
        n = int(.22 * SR); tt = np.arange(n) / SR
        pof = (rng.uniform(-1, 1, n) * .8 + np.sin(2 * np.pi * (180 - 300 * tt) * tt)) * np.exp(-tt * 18)
        por(e["t"], pof, .55)
    elif e["tipo"] == "matamata":   # sirene curta
        for k in range(3):
            n = int(.35 * SR); tt = np.arange(n) / SR
            por(e["t"] + k * .4, np.sin(2 * np.pi * (600 + 300 * np.sin(2 * np.pi * 3 * tt)) * tt) * np.exp(-tt * 3) * .25)
    elif e["tipo"] in ("fim", "cartao"):   # fanfarra
        for k, f in enumerate([523.25, 659.25, 783.99, 1046.5]):
            por(e["t"] + k * .12, tom(f, .5 if k < 3 else 1.1, "quadrada", r=.2), .12)
            por(e["t"] + k * .12, tom(f / 2, .5 if k < 3 else 1.1, "serra", r=.2), .06)

# narração: música abaixa enquanto a voz fala
voz = np.zeros(N); abaixa = np.ones(N)
for v in d.get("voz", []):
    with wave.open(v["arquivo"]) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
    i = int(v["t"] * SR); j = min(N, i + len(x))
    voz[i:j] += x[: j - i]
    a0, a1 = max(0, i - int(.15 * SR)), min(N, j + int(.3 * SR)); abaixa[a0:a1] = .28
k = int(.12 * SR); abaixa = np.convolve(abaixa, np.ones(k) / k, mode="same")   # transição suave
if np.max(np.abs(voz)) > 0: voz = voz / np.max(np.abs(voz)) * .95
mix = musica * abaixa + mix * np.where(abaixa < 1, .6, 1) + voz * 1.0

# fade in/out e normaliza
fi, fo = int(.4 * SR), int(1.2 * SR)
mix[:fi] *= np.linspace(0, 1, fi); mix[int(TOTAL * SR) - fo:int(TOTAL * SR)] *= np.linspace(1, 0, fo); mix[int(TOTAL * SR):] = 0
mix = mix / (np.max(np.abs(mix)) + 1e-9) * .89
with wave.open(sys.argv[2], "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix * 32767).astype(np.int16).tobytes())
print("som pronto", sys.argv[2], f"{TOTAL:.1f}s")
