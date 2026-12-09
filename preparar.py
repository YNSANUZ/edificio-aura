"""Prepara as vozes do Reel: gera a fala de cada grito (voz real em português, edge-tts),
mede a duração e grava roteiro_calc.json com o tempo de cada grito (frase maior = grito mais longo).
A voz combina com o boneco sorteado pelo @ (homem/mulher, criança/idoso)."""
import asyncio, json, subprocess, sys, zlib
from pathlib import Path
import edge_tts

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI / "saida"; SAIDA.mkdir(exist_ok=True)
R = json.loads((AQUI / (sys.argv[1] if len(sys.argv) > 1 else "roteiro.json")).read_text(encoding="utf-8"))

# os 20 bonecos (img/corpoN.png): M = homem, F = mulher; jovem/idoso mudam o tom
TIPO = {1: "M jovem", 2: "F", 3: "M", 4: "F", 5: "M idoso", 6: "F idosa", 7: "M", 8: "F", 9: "M jovem", 10: "F",
        11: "M jovem", 12: "M", 13: "F", 14: "M jovem", 15: "F idosa", 16: "M", 17: "F", 18: "M", 19: "M jovem", 20: "F"}


def fnv(s):  # mesmo hash do palco.js (bonecoDe)
    h = 2166136261
    for ch in s:
        h ^= ord(ch); h = (h * 16777619) & 0xFFFFFFFF
    return h


def boneco(u): return 1 + fnv(u) % 20


def voz_para(u):
    tipo = TIPO[boneco(u)]
    if tipo.startswith("F"):
        nome = "pt-BR-FranciscaNeural" if zlib.crc32(u.encode()) % 2 else "pt-BR-ThalitaMultilingualNeural"
    else:
        nome = "pt-BR-AntonioNeural"
    tom = "+18Hz" if "jovem" in tipo else "-12Hz" if "idos" in tipo else "+6Hz"
    return nome, tom


def frase(txt):  # em maiúsculas a voz soletra; deixa em frase normal
    t = txt.lower().strip()
    return t[:1].upper() + t[1:]


def duracao(arq):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(arq)],
                       capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


async def main():
    for i, v in enumerate(R["vencedores"]):
        nome, tom = voz_para(v["u"])
        arq = SAIDA / f"voz_{i}.mp3"
        await edge_tts.Communicate(frase(v["texto"]), nome, rate="+12%", pitch=tom, volume="+20%").save(str(arq))
        d = duracao(arq)
        palavras = len(v["texto"].split())
        v["voz"] = arq.name
        v["voz_dur"] = round(d, 3)
        # tempo no palco: o maior entre a fala + respiro e o tempo de leitura (~3 palavras/s + 1 s)
        v["grito"] = round(max(R["tempos"]["grito"], d + .9, palavras / 3 + 1.0), 2)
        print(f"{v['u']:<14} boneco {boneco(v['u']):>2} {nome:<32} fala {d:4.1f}s -> palco {v['grito']}s")
    (AQUI / "roteiro_calc.json").write_text(json.dumps(R, ensure_ascii=False, indent=2), encoding="utf-8")


asyncio.run(main())
