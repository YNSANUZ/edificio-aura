"""Narração do Reel da Nave AURA (voz sintética pt-BR, edge-tts), explicando o jogo para quem vê pela 1ª vez.
Cada fala tem um momento-alvo no vídeo; se a anterior ainda não acabou, espera ela terminar."""
import asyncio, re, subprocess, wave
from pathlib import Path
import edge_tts

VOZ = "pt-BR-AntonioNeural"


def falado(nome):
    """@bernardo_w.s -> 'bernardo w s' (o robô de voz lê melhor)"""
    n = re.sub(r"\d{3,}", " ", (nome or "").lstrip("@"))   # números compridos atrapalham a leitura
    n = re.sub(r"[._]+", " ", n); n = re.sub(r"\s+", " ", n).strip()
    return n or "um tripulante"


def roteiro(eventos, campeao, elemento):
    ev = {e["tipo"]: e["t"] for e in eventos}
    fim, cartao, b = ev.get("fim", 40), ev.get("cartao", 50), ev.get("inicio", 0)   # b = fim da abertura do Sigma
    sigma = next((e.get("nome") for e in eventos if e["tipo"] == "sigma"), None)
    falas = [(0.2, f"{falado(sigma)} virou o Sigma do dia!")] if sigma else []
    falas += [
        (b + 0.3, "Bem-vindo à Nave AURA! Aqui, quem comenta no Instagram vira tripulante e ganha um quarto na nave."),
        (b + 7.5, "No convés rola a batalha de pedra, papel e tesoura. Pedra esmaga tesoura, tesoura corta papel e papel cobre pedra."),
        (b + 16, "Perdeu? Leva um POF e volta direto pro quarto!"),
    ]
    disse_matamata = "matamata" in ev and ev["matamata"] < fim - 3
    if disse_matamata:
        falas.append((ev["matamata"], "Sobrou um elemento só: é mata-mata! Agora ganha quem tiver mais AURA."))
    if elemento:
        falas.append((fim + .3, f"{elemento.capitalize()} venceu!" + ("" if disse_matamata else
                     " E quando sobra um elemento só, vira mata-mata: ganha quem tiver mais AURA!")))
    elif not disse_matamata:
        falas.append((fim + .3, "No mata-mata, ganha quem tiver mais AURA!"))
    if campeao:
        falas.append((cartao + .2, f"{'E o novo Sigma do dia é' if sigma else 'E o campeão do dia é'} {falado(campeao)}! Quer participar? Comente AURA e venha fazer parte dessa nave."))
    else:
        falas.append((cartao + .2, "Quer participar? Comente AURA e venha fazer parte dessa nave."))
    return falas


def duracao(wav):
    with wave.open(str(wav)) as w:
        return w.getnframes() / w.getframerate()


async def _gerar(falas, pasta):
    arqs = []
    for i, (_, texto) in enumerate(falas):
        mp3 = pasta / f"_voz{i}.mp3"
        await edge_tts.Communicate(texto, VOZ, rate="+8%", pitch="-2Hz", volume="+10%").save(str(mp3))
        wav = pasta / f"_voz{i}.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp3), "-ac", "1", "-ar", "44100", str(wav)], check=True)
        arqs.append(wav)
    return arqs


def montar(eventos, total, campeao, elemento, pasta):
    """Devolve [{t, arquivo}] sem falas encavaladas, cabendo no vídeo."""
    falas = roteiro(eventos, campeao, elemento)
    arqs = asyncio.run(_gerar(falas, Path(pasta)))
    saida, livre = [], 0.0
    for (alvo, _), wav in zip(falas, arqs):
        t = max(alvo, livre + .25)
        d = duracao(wav)
        if t + d > total - .3:   # não cabe: tenta encaixar antes do fim
            t = max(livre + .1, total - .3 - d)
            if t < livre:
                continue
        saida.append({"t": round(t, 3), "arquivo": str(wav)})
        livre = t + d
    return saida
