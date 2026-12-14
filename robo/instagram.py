"""Acesso ao Instagram do @comenteaura (copiado do Palco do Grito): ler comentários.
Usa os segredos que já existem no GitHub: IG_DM_TOKEN (login do Instagram, graph.instagram.com) e/ou
IG_TOKEN (login do Facebook, graph.facebook.com). Escolhe sozinho a combinação que funciona."""
import calendar, json, os, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path
CAPA_MS = 2500   # capa do Reel: o quadro aos 2,5 s (abertura com o nome do Sigma do Dia)

VER = "v21.0"
IG_USER_ID = "17841465361646062"   # @comenteaura (mesmo do motor do prédio)


class ErroIG(Exception):
    pass


def _req(metodo, url, params=None, dados=None, cabecalhos=None, tempo=60):
    if params:
        url += ("&" if "?" in url else "?") + urllib.parse.urlencode(params)
    corpo = None
    if isinstance(dados, (bytes, bytearray)):
        corpo = dados
    elif dados is not None:
        corpo = urllib.parse.urlencode(dados).encode()
    r = urllib.request.Request(url, data=corpo, method=metodo, headers={"User-Agent": "nave-aura/1.0", **(cabecalhos or {})})
    try:
        with urllib.request.urlopen(r, timeout=tempo) as resp:
            return json.loads(resp.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        try:
            corpo = e.read().decode(errors="replace")
            erro = json.loads(corpo).get("error") if corpo.strip().startswith("{") else None
            msg = f"HTTP {e.code}: " + (f"{erro.get('message')} (code {erro.get('code')}/{erro.get('error_subcode')})" if isinstance(erro, dict) else corpo[:300])
        except Exception:
            msg = str(e)
        raise ErroIG(msg) from None


class Conta:
    def __init__(self, nome, token, base, user):
        self.nome, self.token, self.base, self.user = nome, token, base, user

    def get(self, caminho, **params):
        return _req("GET", f"{self.base}/{caminho}", {**params, "access_token": self.token})

    def post(self, caminho, **dados):
        return _req("POST", f"{self.base}/{caminho}", dados={**dados, "access_token": self.token})

    def paginas(self, caminho, **params):
        url = f"{self.base}/{caminho}?" + urllib.parse.urlencode({**params, "access_token": self.token})
        while url:
            d = _req("GET", url)
            yield from d.get("data", [])
            url = d.get("paging", {}).get("next")

    # ---------- leitura ----------
    def posts_recentes(self, dias=4):
        corte = time.time() - dias * 86400
        for p in self.paginas(f"{self.user}/media", fields="id,caption,timestamp,comments_count,media_type,permalink", limit=25):
            ts = calendar.timegm(time.strptime(p["timestamp"][:19], "%Y-%m-%dT%H:%M:%S"))
            if ts < corte:
                break
            p["_ts"] = ts
            yield p

    def comentarios(self, media_id):
        return list(self.paginas(f"{media_id}/comments", fields="id,text,username,like_count,timestamp", limit=50))

    # ---------- postagem de Reel (envio direto do arquivo, sem precisar de site) ----------
    def postar_reel(self, arquivo, legenda, log=print, tentativas=5):
        """Cada tentativa abre um contêiner NOVO (um contêiner que falhou não aceita outro envio)."""
        arquivo = Path(arquivo)
        for tentativa in range(tentativas):
            try:
                cid = self._enviar_reel(arquivo, legenda, log)
                break
            except Exception as e:   # falha à toa do Instagram ou da rede: começa do zero
                log(f"  envio falhou ({e}); tentativa {tentativa + 1}/{tentativas}")
                if tentativa == tentativas - 1:
                    raise
                espera = (60, 180, 300, 300, 300)[min(tentativa, 4)]   # espaçado: o Instagram costuma aceitar depois de alguns minutos
                log(f"  espero {espera // 60} min antes de tentar de novo")
                time.sleep(espera)
        pub = self.post(f"{self.user}/media_publish", creation_id=cid)
        mid = pub["id"]
        try:
            link = self.get(mid, fields="permalink").get("permalink")
        except ErroIG:
            link = None
        return mid, link

    def postar_reel_url(self, url, legenda, log=print, tentativas=2):
        """Outro caminho: o Instagram baixa o vídeo de um endereço público (video_url) em vez de receber o arquivo."""
        for tentativa in range(tentativas):
            try:
                cid = self.post(f"{self.user}/media", media_type="REELS", video_url=url, caption=legenda, share_to_feed="true", thumb_offset=CAPA_MS)["id"]
                log(f"  contêiner {cid} (por endereço)")
                self._esperar_processar(cid)
                break
            except Exception as e:
                log(f"  envio por endereço falhou ({e}); tentativa {tentativa + 1}/{tentativas}")
                if tentativa == tentativas - 1:
                    raise
                time.sleep(180)
        mid = self.post(f"{self.user}/media_publish", creation_id=cid)["id"]
        try:
            link = self.get(mid, fields="permalink").get("permalink")
        except ErroIG:
            link = None
        return mid, link

    def _esperar_processar(self, cid):
        for _ in range(60):   # até ~10 min processando
            st = self.get(cid, fields="status_code,status")
            if st.get("status_code") == "FINISHED":
                return cid
            if st.get("status_code") in ("ERROR", "EXPIRED"):
                raise ErroIG(f"o Instagram recusou o vídeo: {st}")
            time.sleep(10)
        raise ErroIG("o Instagram demorou demais para processar o vídeo")

    def _enviar_reel(self, arquivo, legenda, log):
        cont = self.post(f"{self.user}/media", media_type="REELS", upload_type="resumable", caption=legenda, share_to_feed="true", thumb_offset=CAPA_MS)
        cid = cont["id"]
        uri = cont.get("uri") or f"https://rupload.facebook.com/ig-api-upload/{VER}/{cid}"
        log(f"  contêiner {cid}; enviando {arquivo.stat().st_size // 1024} KB")
        _req("POST", uri, dados=arquivo.read_bytes(), tempo=600, cabecalhos={
            "Authorization": f"OAuth {self.token}", "offset": "0", "file_size": str(arquivo.stat().st_size)})
        return self._esperar_processar(cid)


def contas_possiveis():
    out = []
    dm, ig = os.environ.get("IG_DM_TOKEN", ""), os.environ.get("IG_TOKEN", "")
    for nome, tok in (("IG_DM_TOKEN", dm), ("IG_TOKEN", ig)):
        if not tok:
            continue
        if tok.startswith("IG"):
            out.append(Conta(nome, tok, f"https://graph.instagram.com/{VER}", "me"))
        else:
            out.append(Conta(nome, tok, f"https://graph.facebook.com/{VER}", IG_USER_ID))
    return out


def validade(c):
    """Quando o token vence (0 = nunca). Só funciona para tokens do Facebook (graph.facebook.com)."""
    if "facebook" not in c.base:
        return {"validade": "desconhecida (token do Instagram dura 60 dias e é renovado com refresh)"}
    try:
        d = _req("GET", f"{c.base}/debug_token", {"input_token": c.token, "access_token": c.token}).get("data", {})
        fmt = lambda t: "nunca" if not t else time.strftime("%d/%m/%Y", time.gmtime(t))
        return {"tipo": d.get("type"), "vence": fmt(d.get("expires_at")), "acesso_dados_vence": fmt(d.get("data_access_expires_at")),
                "valido": d.get("is_valid"), "escopos": d.get("scopes")}
    except ErroIG as e:
        return {"validade_erro": str(e)}


def diagnostico(log=print):
    """Testa cada token: ler posts, ler curtidas dos comentários e se pode publicar. Não posta nada."""
    res = {}
    for c in contas_possiveis():
        r = {"base": c.base}
        try:
            eu = c.get(c.user, fields="username")
            r["usuario"] = eu.get("username")
            posts = list(c.posts_recentes(dias=30))
            r["posts_30d"] = len(posts)
            com = next((p for p in posts if p.get("comments_count")), None)
            if com:
                cs = c.comentarios(com["id"])[:3]
                r["comentario_campos"] = sorted(cs[0].keys()) if cs else []
            r["ler"] = True
        except ErroIG as e:
            r["ler"] = False; r["erro_ler"] = str(e)
        try:
            r["limite_publicacao"] = c.get(f"{c.user}/content_publishing_limit", fields="config,quota_usage").get("data")
            r["publicar"] = True
        except ErroIG as e:
            r["publicar"] = False; r["erro_publicar"] = str(e)
        r.update(validade(c))
        res[c.nome] = r
        log(f"{c.nome}: {json.dumps(r, ensure_ascii=False)}")
    return res


def escolher(precisa_publicar=False):
    for c in contas_possiveis():
        try:
            c.get(c.user, fields="username")
            if precisa_publicar:
                c.get(f"{c.user}/content_publishing_limit", fields="config")
            return c
        except ErroIG:
            continue
    raise ErroIG("nenhum token conseguiu " + ("publicar" if precisa_publicar else "ler") + " no Instagram")
