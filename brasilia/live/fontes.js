// De onde vêm os eventos. Toda fonte entrega o formato de backend/LEITOR.md:
//   { tipo:"comentario"|"curtida"|"presente", id, t, fonte, autor:{id,nome,papel}|null, texto, quantidade, total, presente }
// Para trocar de fonte, escreva outra função que devolva { ligar(receber, estado), desligar() }.
(function (G) {
  const NOMES = ['Joãozinho', 'Maria Bonita', 'Tonho Pastel', 'Dona Cida', 'Kaique', 'Lelê', 'Paulinha', 'Seu Osmar', 'Duda', 'Betinho', 'Jurema', 'Vitinho', 'Nanda', 'Cleiton', 'Rafa Gama', 'Tia Lu', 'Zeca', 'Bia', 'Gustavo', 'Tainá', 'Wesley', 'Carol', 'Mano Téo', 'Ivone', 'Neto', 'Sol', 'Caio', 'Dedé', 'Lorena', 'Biel', 'Marlene', 'Juca', 'Pri', 'Tadeu', 'Yasmin', 'Otávio', 'Fê', 'Nina', 'Samuca', 'Rosângela', 'Igor', 'Mel', 'Chico', 'Aline', 'Davi', 'Tita', 'Marcão', 'Lívia', 'Edson', 'Gabi', 'Russo', 'Cacau', 'Léo', 'Sandra', 'Pedrinho', 'Moana', 'Ronaldo', 'Jéssica', 'Beto', 'Lia'];
  const PAPO = ['cheguei', 'oi gente', 'kkkkk', 'pombo', 'pombo', 'boa noite Brasília', 'pru pru', 'eita', 'não fui eu'];
  const JEITOS = [(n) => `${n}`, (n) => `${n}`, (n) => `voto ${n}`, (n) => `é o ${n}!!`, (n) => `${n} certeza`, (n) => `#${n}`];

  // Público de mentira. Vota pelo que se vê na tela (roda da pista, quem demora no milho); nunca sabe quem é o assassino.
  function simulada(jogo, op = {}) {
    const r = G.sorteador(op.semente == null ? Math.random() * 2 ** 32 : op.semente), um = (l) => l[Math.floor(r() * l.length)];
    const teto = op.gente || 45, atraso = op.atraso == null ? [5, 20] : [0, op.atraso];
    let ligado = false, receber = null, gente = [], total = 0, seq = 0, chega = 0, curte = 0, mima = 60, saida = [];
    const manda = (e) => saida.push([jogo.t + atraso[0] + r() * (atraso[1] - atraso[0]), { id: 'sim' + ++seq, t: Date.now(), fonte: 'simulada', ...e }]);
    const nova = () => { const v = Math.floor(gente.length / NOMES.length), n = NOMES[gente.length % NOMES.length] + (v ? ' ' + (v + 1) : ''); const p = { autor: { id: 'sim:' + gente.length, nome: n, papel: 'publico' }, atencao: (op.atencao || 0.45) * (0.35 + r() * 1.3), chuta: r() < 0.2, nota: new Map(), prox: jogo.t + 4 + r() * 30 }; gente.push(p); manda({ tipo: 'comentario', autor: p.autor, texto: um(PAPO) }); };
    const soma = (p, n, v) => p.nota.set(n, (p.nota.get(n) || 0) + v);
    const cada = (f) => { if (ligado) for (const p of gente) if (!p.chuta) f(p); };
    jogo.on('morte', (e) => { const claro = new Map(e.perto.map((n) => [n, 0.15 + 0.85 * r()])); cada((p) => { // plaquinha na frente atrapalha todo mundo igual
      for (const n of e.perto) if (r() < p.atencao * claro.get(n)) soma(p, n, 1);
      if (r() < p.atencao) for (const [n, v] of p.nota) if (!e.perto.includes(n)) p.nota.set(n, v * 0.7);
      if (r() < 0.3) { const o = um(jogo.vivos); if (o) soma(p, o.num, 0.8); } // confusão
    }); });
    jogo.on('fimChuva', (e) => cada((p) => { if (r() < p.atencao * 0.6) { for (const n of e.lentos) soma(p, n, 0.7); for (const n of e.vigias) soma(p, n, 0.6); } }));
    jogo.on('fase', (e) => { if (e.fase === 'entrada') for (const p of gente) { p.nota.clear(); p.prox = jogo.t + 32 + r() * 40; } if (e.fase === 'final') for (const p of gente) p.prox = jogo.t + r() * 12; });
    const votar = (p) => {
      p.prox = jogo.t + 18 + r() * 30;
      const vivos = jogo.vivos; if (!vivos.length || r() < 0.12) return;
      let n; const pl = jogo.placar();
      if (p.chuta || !p.nota.size) { if (!p.chuta && jogo.fase === 'jogo') return; n = um(vivos).num; }
      else if (pl.length && r() < 0.3) n = pl[0].num;
      else { let m = -1; for (const v of vivos) { const x = (p.nota.get(v.num) || 0) + r() * 0.5; if (x > m) { m = x; n = v.num; } } }
      manda({ tipo: 'comentario', autor: p.autor, texto: um(JEITOS)(n) });
    };
    return {
      ligar(f) { receber = f; ligado = true; if (!gente.length) for (let i = 0; i < Math.min(op.inicio == null ? 14 : op.inicio, teto); i++) nova(); },
      desligar() { ligado = false; saida = []; },
      passo(dt) {
        if (!ligado) return;
        if ((chega -= dt) < 0 && gente.length < teto) { chega = (3 + r() * 6) * Math.min(1, 45 / teto); nova(); }
        if ((curte -= dt) < 0) { curte = 1 + r() * 2; const q = 1 + Math.floor(r() * 3); total += q; manda({ tipo: 'curtida', autor: null, quantidade: q, total }); }
        if ((mima -= dt) < 0 && gente.length) { mima = 50 + r() * 60; manda({ tipo: 'presente', autor: um(gente).autor, texto: '', quantidade: 1, presente: { nome: 'Milho dourado', classe: 'presente', valor: null, moeda: null } }); }
        if (jogo.fase === 'jogo' || jogo.fase === 'final') for (const p of gente) if (jogo.t > p.prox) votar(p);
        const agora = saida.filter((x) => x[0] <= jogo.t); saida = saida.filter((x) => x[0] > jogo.t);
        for (const [, e] of agora) receber(e);
      },
    };
  }

  // Aceita o formato completo (autor:{id,nome}) e o curto do time ({id,nome,texto,tipo,hora}). ÚNICO lugar que traduz evento.
  function adaptar(e) {
    if (!e || typeof e !== 'object') return null;
    if (e.autor === undefined && typeof e.nome === 'string') e = { ...e, autor: { id: 'nome:' + e.nome.trim().toLowerCase(), nome: e.nome, papel: 'publico' } }; // no formato curto o id pode ser o do comentário
    if (e.autor && (e.autor.id == null || e.autor.nome == null)) return null;
    return ['comentario', 'curtida', 'presente'].includes(e.tipo) ? e : null;
  }
  // Live de verdade: servidor.mjs repassa o leitor do back-end por SSE, só neste computador.
  // O servidor manda um "pulso" a cada 4 s. Sem pulso por 12 s, ou com estado que não seja de leitura, a leitura PAROU e a tela diz isso.
  const LENDO = ['lendo', 'ligado', 'conectado', 'ao vivo', 'aovivo', 'ok'];
  function leitor(url) {
    let es = null, vivo = 0, est = 'conectando', relogio = null;
    const parado = () => !LENDO.includes(String(est).toLowerCase()) || performance.now() - vivo > 12000;
    return {
      parado, get estado() { return parado() && LENDO.includes(est) ? 'sem resposta' : est; },
      ligar(receber, estado, esconder) {
        es = new EventSource(url); const avisa = () => estado && estado(this.estado, parado());
        es.onmessage = (m) => { vivo = performance.now(); try { const e = adaptar(JSON.parse(m.data)); if (e) receber(e); } catch (e) { console.warn('evento ruim', e.message); } };
        const pega = (m) => { vivo = performance.now(); try { est = JSON.parse(m.data).estado || est; } catch (e) { /* sem detalhe */ } avisa(); };
        es.addEventListener('estado', pega); es.addEventListener('pulso', pega);
        es.addEventListener('esconder', (m) => { try { esconder && esconder(JSON.parse(m.data)); } catch (e) { /* ignora */ } });
        es.onerror = () => { est = 'sem leitor'; avisa(); if (es && es.readyState === 2) { es.close(); setTimeout(() => es && this.ligar(receber, estado, esconder), 3000); } };
        clearInterval(relogio); relogio = setInterval(avisa, 1000);
      },
      desligar() { es && es.close(); es = null; clearInterval(relogio); }, passo() {},
    };
  }
  G.Fontes = { simulada, leitor, adaptar };
})(typeof window === 'undefined' ? globalThis : window);
