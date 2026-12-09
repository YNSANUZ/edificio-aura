"""Filtro dos gritos (regras em REGRAS_FILTRO.md, decididas pelo dono em 09/12/2026).
PODE política. NÃO PODE: nome/@ de outras pessoas, pedido de Pix/dinheiro, contato/link,
ofensa pesada/ódio, morte/sangue/autolesão, texto vazio/só emoji/spam.
limpar(texto, autor) -> texto pronto para o palco (MAIÚSCULAS, até ~90 caracteres) ou None se não pode."""
import re, unicodedata

MAX = 90


def _sem_acento(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def _pal(s):
    return re.findall(r"[a-z0-9]+", _sem_acento(s.lower()))


# dinheiro / Pix / contato
DINHEIRO = re.compile(r"\b(pix|chave|cpf|cnpj|agencia|conta\s+corrente|banco|transfer\w*|deposit\w*|vaquinha|rifa|doa(c|ç)(ao|ão|oes|ões)|"
                      r"me\s+(manda|mande|da|de|empresta)\s+(um|uns|o)?\s*(dinheiro|grana|real|reais|conto|pix)|dinheiro|grana|r\$\s*\d|\d+\s*(reais|conto))\b", re.I)
CONTATO = re.compile(r"(https?://|www\.|\.com\b|\.br\b|wa\.me|whats\s*app|zap\b|telegram|direct\b|\bdm\b|e-?mail|@\w+\.\w+|\(?\d{2}\)?\s*9?\d{4}[-\s]?\d{4})", re.I)
MENCAO = re.compile(r"@[\w.]+")

# ofensa pesada / ódio / violência (lista curta e objetiva; palavrão leve tipo "porra" passa)
PESADO = {"viado", "viadinho", "bicha", "traveco", "macaco", "macaca", "crioulo", "nego safado", "sapatao", "retardado",
          "mongoloide", "aleijado", "puta", "putinha", "vadia", "piranha", "arrombado", "arrombada", "corno", "cuzao", "fdp",
          "filho da puta", "vagabunda", "estupr", "nazista", "hitler", "pedofil", "caralho", "buceta", "pau no cu", "vai tomar no cu", "vtnc", "tnc"}
MORTE = {"morte", "morrer", "morra", "morre", "matar", "mata", "mato", "matei", "suicid", "me matar", "se matar", "sangue",
         "sangrar", "facada", "tiro", "assassin", "enforc", "cortar os pulsos", "corpo morto", "defunto", "cadaver"}

# nomes próprios comuns (para evitar expor terceiros): se o grito cita um nome, não entra
NOMES = set("""ana maria joao jose antonio francisco carlos paulo pedro lucas luiz luis marcos gabriel rafael daniel marcelo bruno
eduardo felipe raimundo rodrigo manoel mateus matheus andre fernando fabio leonardo gustavo guilherme leandro tiago thiago
diego vitor victor sergio claudio ricardo julio juliana adriana marcia fernanda patricia aline sandra camila amanda bruna
jessica leticia julia luciana vanessa mariana gabriela vera vitoria larissa claudia beatriz rita luana sonia renata eliane
josefa simone natalia cristiane carla debora rosangela jaqueline rosa daniela aparecida marlene terezinha raquel bianca
isabela isabella sofia sophia alice laura helena valentina heloisa livia lorena manuela giovanna enzo arthur miguel heitor
davi bernardo samuel theo lorenzo benjamin henrique murilo caio nicolas joaquim otavio igor vinicius kaique kauan wesley
wellington jefferson anderson alex alexandre everton edson erick jorge roberto renan renato roger ronaldo silvio tatiane
priscila michele michelle viviane kelly karina karen carol carolina paula sabrina tais thais yasmin emily lara lais
lula bolsonaro dilma temer moro haddad ciro tarcisio alckmin""".split())


def _tem(pal_txt, conjunto):
    junto = " " + " ".join(pal_txt) + " "
    for termo in conjunto:
        if " " in termo:
            if f" {termo} " in junto:
                return True
        elif any(p.startswith(termo) if len(termo) >= 5 else p == termo for p in pal_txt):
            return True
    return False


def motivo_recusa(texto, autor=""):
    t = (texto or "").strip()
    pal = _pal(t)
    letras = re.sub(r"[^a-zA-ZÀ-ÿ]", "", t)
    if len(letras) < 6 or len(pal) < 2:
        return "curto/só emoji"
    if " ".join(pal) in ("aura", "aura aura", "eu", "kkk"):
        return "spam"
    if re.search(r"(.)\1{7,}", t) and len(set(pal)) <= 2:
        return "spam"
    for m in MENCAO.findall(t):
        if m[1:].lower() != (autor or "").lower():
            return "menciona outra pessoa"
    if DINHEIRO.search(t) or DINHEIRO.search(_sem_acento(t)):
        return "dinheiro/pix"
    if CONTATO.search(t):
        return "contato/link"
    if _tem(pal, PESADO):
        return "ofensa"
    if _tem(pal, MORTE):
        return "morte/violência"
    if any(p in NOMES for p in pal):
        return "nome de pessoa"
    return None


def limpar(texto, autor=""):
    if motivo_recusa(texto, autor):
        return None
    t = MENCAO.sub("", texto)
    t = re.sub(r"\s+", " ", t).strip(" -–—:;,.")
    # tira emojis e símbolos estranhos (a voz não lê e a fonte pode não ter)
    t = "".join(c for c in t if unicodedata.category(c)[0] in "LNPZ" or c in "?!,.'\"-")
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) > MAX:
        t = t[:MAX].rsplit(" ", 1)[0].rstrip(",;:") + "…"
    if not re.search(r"[.!?…]$", t):
        t += "!"
    return t.upper() if len(re.sub(r"[^A-Za-zÀ-ÿ]", "", t)) >= 6 else None


if __name__ == "__main__":
    testes = [
        ("Eu não vi sua mensagem, tava sem internet", "nina"), ("me manda um pix ai kkk", "a"), ("@joao_123 te amo", "a"),
        ("AURA", "a"), ("o governo tem que baixar a gasolina!!!", "a"), ("Ana, volta pra mim", "a"), ("😂😂😂", "a"),
        ("chama no zap 61 99999-9999", "a"), ("segunda-feira devia ser proibida", "a"), ("vou te matar de rir", "a"),
        ("porra, acordei atrasado de novo", "a"), ("Fora Lula", "a"), ("a escola devia começar meio-dia", "a"),
    ]
    for txt, au in testes:
        print(f"{txt[:40]:<42} -> {limpar(txt, au) or 'RECUSADO: ' + motivo_recusa(txt, au)}")
