// Junta tudo: jogo, fonte de eventos, palco 3D e textos. Texto de estranho entra só por textContent.
(function () {
  const q = new URLSearchParams(location.search), $ = (s) => document.querySelector(s), quadro = $('#quadro');
  const num = (n, d) => { const v = Number(q.get(n)); return q.has(n) && Number.isFinite(v) && v > 0 ? v : d; };
  let vertical = q.has('modo') ? q.get('modo') !== 'horizontal' : innerHeight >= innerWidth;
  const op = { curtidasPorChuva: num('milho', 25), max: Math.min(24, Math.max(6, num('max', 16))) }; op.min = Math.min(10, op.max); if (q.has('semente')) op.semente = num('semente', 1);
  if (q.get('fonte') === 'leitor') { op.tempos = { jogo: 90, final: 40 }; op.folga = 18; } // na live de verdade o voto demora a chegar
  try { op.barrados = JSON.parse(sessionStorage.getItem('barrados') || '[]'); } catch (e) { /* sem memória */ }
  const jogo = new Jogo(op), palco = new Palco($('#tela'), jogo), vel = num('vel', 1);

  // ---------- fontes ----------
  const receber = (e) => { if ((e = Fontes.adaptar(e))) { if (e.fonte === 'simulada') quadro.classList.add('simulado'); jogo[e.tipo](e); } };
  const sim = Fontes.simulada(jogo, { semente: q.has('semente') ? num('semente', 1) + 1 : null, gente: num('gente', 45), atencao: 0.3 });
  const real = q.get('fonte') === 'leitor' ? Fontes.leitor('/eventos') : null; let estado = '', simOn = false, parou = !!real;
  const mostraFonte = () => { $('#fonte').textContent = (real ? 'Leitor da live: ' + (estado || 'conectando') : 'Sem leitor da live') + ' · público simulado ' + (simOn ? 'LIGADO' : 'desligado'); };
  const simular = (l) => { simOn = l; l ? sim.ligar(receber) : sim.desligar(); quadro.classList.toggle('simulado', l); mostraFonte(); };
  const pausar = (p) => { parou = p; quadro.classList.toggle('parado', p); }; // leitura parada: o jogo congela e a tela avisa
  const esconder = (d) => { if (d.id) jogo.barrar(d.id); else if (d.nome) jogo.barrarNome(d.nome); };
  if (real) { pausar(true); real.ligar(receber, (e, p) => { estado = e; pausar(p); mostraFonte(); }, esconder); }
  simular(real ? q.get('simulado') === '1' : q.get('simulado') !== '0');

  // ---------- tamanho ----------
  function ajustar() { const W = vertical ? 1080 : 1920, H = vertical ? 1920 : 1080, e = Math.min(innerWidth / W, innerHeight / H); quadro.classList.toggle('deitado', !vertical); quadro.style.transform = `scale(${e}) translate(-50%,-50%)`; palco.tamanho(W, H, vertical); jogo.c.largura = vertical ? 12 : 17; jogo.c.fundo = vertical ? 16 : 9.5; }
  addEventListener('resize', ajustar); ajustar();

  // ---------- textos ----------
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const muda = (e, x) => { if (e.textContent !== String(x)) e.textContent = x; };
  const ORDENS = { entrada: ['Comente ', 'POMBO', ' e vire um pombo. Um deles é o assassino!'], jogo: ['Digite o ', 'número', ' do suspeito. Ele está em toda roda vermelha.'], final: ['', 'Última chance:', ' digite o número do assassino agora!'], revelacao: ['O mais votado é…'], placar: ['Comente ', 'POMBO', ' para jogar a próxima rodada!'], conta: ['', 'Tempo esgotado!', ' Contando os votos que ainda estão chegando.'] };
  let some = 0, someP = 0;
  function aviso(tipo, texto, s = 3.2) { const a = $('#aviso'); a.className = 'on ' + tipo; a.replaceChildren(el('span', '', texto)); some = s; }
  const ordem = (f) => $('#ordem').replaceChildren(...ORDENS[f].map((t, i) => (i === 1 ? el('em', '', t) : document.createTextNode(t))));
  let quem = [], contando = false; // quem: pessoas citadas nos avisos do momento
  const morador = (id) => { const p = jogo.pessoas.get(id), n = p && !p.nome.startsWith('Visitante') && numeros.get(Nomes.seco(p.cru).replace(/^@/, '').trim()); return n ? ` (morador ${n})` : ''; };
  const numeros = new Map(); if (location.protocol.startsWith('http')) fetch('../dados/moradores.json').then((r) => (r.ok ? r.json() : null)).then((d) => { for (const m of (d && d.moradores) || []) numeros.set(Nomes.seco(m.nome).replace(/^@/, ''), m.n); }).catch(() => {});
  function fase(f) {
    for (const n of FASES) quadro.classList.toggle(n, n === f);
    const o = $('#ordem'); ordem(f); quem = [];
    $('#fim').replaceChildren(); passo = 0; if (f !== 'jogo') $('#aviso').className = '';
    if (f === 'entrada') { for (const p of placas.values()) p.e.remove(); placas.clear(); }
    if (f === 'jogo') aviso('', 'Um destes pombos é o assassino. Fique de olho!', 4);
    if (f === 'revelacao') { Som.tocar('rufo'); if (jogo.resultado && !jogo.resultado.alvo) muda(o, 'Ninguém votou! O assassino era…'); }
    if (f === 'placar') fimDaRodada();
  }
  const placas = new Map(), ALT = 58; let passo = 0;
  jogo.on('fase', (e) => fase(e.fase));
  jogo.on('morte', (e) => { quem = [e.id]; aviso('morte', `${e.nome} virou frango! Foi alguém da roda.`, 3.6); Som.tocar('morte'); perto = { t: 3.6, l: new Set(e.perto) }; });
  jogo.on('chuva', (e) => { aviso('milho', e.publico ? 'As curtidas fizeram chover milho!' : 'Milho! Quem demora para comer?', 3.6); Som.tocar('milho'); });
  jogo.on('entrou', () => Som.tocar('pru'));
  jogo.on('presente', (e) => { quem.push(e.id); const p = $('#presente'); muda(p, `${e.nome} mandou um presente!`); p.className = 'on'; someP = 4; Som.tocar('presente'); });
  // esconder: apaga avisos com o nome e refaz tudo o que estiver escrito
  jogo.on('escondeu', (e) => {
    if (quem.includes(e.id)) { $('#aviso').className = ''; $('#aviso').replaceChildren(); $('#presente').className = ''; $('#presente').textContent = ''; }
    quem = quem.filter((x) => x !== e.id); novos = novos.filter((x) => x.id !== e.id); placar.ch = textos.ch = null;
    if (jogo.fase === 'placar') fimDaRodada(); if (jogo.fase === 'revelacao') { $('#fim').replaceChildren(); mudo = true; passo = 0; revelacao(); mudo = false; }
    try { sessionStorage.setItem('barrados', JSON.stringify([...jogo.barrados])); } catch (x) { /* sem memória */ }
  });
  let novos = [], mudo = false; jogo.on('fila', (e) => { novos.push(e); if (novos.length > 40) novos.shift(); });
  let perto = { t: 0, l: new Set() };

  function revelacao() {
    const R = jogo.resultado, F = $('#fim'), t = jogo.tf; if (!R) return;
    const poe = (n, c, grito, sub, som) => { if (passo >= n) return; passo = n; F.replaceChildren(el('div', 'grito ' + c, grito), el('div', 'sub', sub)); som && !mudo && Som.tocar(som); };
    const votos = (n) => n + (n === 1 ? ' voto' : ' votos');
    if (R.alvo && passo < 1) poe(1, '', `${R.alvo.nome}?`, `Nº ${R.alvo.num}, com ${votos(R.votosAlvo)}`);
    if (R.pegou && t > 4.6) poe(2, 'ok', 'É o assassino!', 'Estava de disfarce o tempo todo', 'pegou');
    if (!R.pegou && R.alvo && t > 4.6) poe(2, 'nao', 'Era inocente!', `${R.alvo.nome} perdeu as penas à toa`, 'errou');
    if (!R.pegou && t > 9.8) poe(3, 'nao', `Era ${R.assassino.nome}!`, `O nº ${R.assassino.num} escapou de vocês${morador(R.assassino.id)}`);
  }
  function fimDaRodada() {
    const R = jogo.resultado, F = $('#fim'), n = R.acertaram.length, ul = el('ul'); ordem('placar');
    const cabe = vertical ? 15 : 12; R.acertaram.slice(0, cabe).forEach((a) => ul.append(el('li', '', a.nome + morador(a.id)))); if (n > cabe) ul.append(el('li', 'mais', `e mais ${n - cabe}`));
    F.replaceChildren(el('div', 'grito ' + (R.pegou ? 'ok' : 'nao'), R.pegou ? 'Vocês pegaram!' : 'Ele escapou!'), el('div', 'sub', `O assassino era ${R.assassino.nome}, nº ${R.assassino.num}`), el('h3', '', n ? (n === 1 ? '1 pessoa acertou' : `${n} pessoas acertaram`) : 'Ninguém votou nele desta vez'), ul);
  }

  function placar() {
    const l = jogo.placar(), ol = $('#votos ol'), cabe = vertical ? 3 : 5, maior = l.length ? l[0].votos : 1;
    const ch = l.slice(0, cabe).map((o) => o.num + ':' + o.votos + ':' + o.nome).join() + vertical + jogo.fase; if (ch === placar.ch) return l; placar.ch = ch;
    const f = l.slice(0, cabe).map((o) => { const li = el('li'), b = el('i'); b.style.width = 100 * o.votos / maior + '%'; li.append(el('strong', '', o.num), el('span', '', o.nome), el('small', '', o.votos + (o.votos === 1 ? ' voto' : ' votos')), b); return li; });
    if (!f.length) { const v = el('li', 'vazio', jogo.fase === 'entrada' ? 'A votação abre quando todos pousarem' : 'Ninguém votou ainda. Digite um número!'); v.style.gridColumn = '1/-1'; f.push(v); }
    ol.replaceChildren(...f); return l;
  }
  function plaquinhas(dt, l) {
    perto.t -= dt; const topo = new Set(l.slice(0, 1).map((o) => o.num)), votos = new Map(l.map((o) => [o.num, o.votos])), R = jogo.resultado;
    const foco = jogo.fase === 'revelacao' && R ? (!R.pegou && (jogo.tf > 8.2 || !R.alvo) ? R.assassino : R.alvo) : null, caixas = [];
    for (const p of jogo.pombos) {
      let o = placas.get(p);
      if (!p.vivo) { if (o) { o.e.remove(); placas.delete(p); } continue; }
      if (!o) { const e = el('div', 'placa'), n = el('span'), v = el('u'); e.append(el('b', '', p.num), n, v); e.onclick = () => { if (!p.casa) jogo.barrar(p.id); }; $('#placas').append(e); o = { e, n, v, x: null }; placas.set(p, o); }
      if (o.nome !== p.nome) { o.nome = p.nome; muda(o.n, p.nome); o.w = 0; }
      const nv = votos.get(p.num) || 0; if (o.nv !== nv) { o.nv = nv; muda(o.v, nv && jogo.fase !== 'revelacao' ? '×' + nv : ''); o.w = 0; }
      const c = 'placa' + (perto.t > 0 && perto.l.has(p.num) ? ' perto' : '') + (topo.has(p.num) ? ' topo' : '') + (p === foco ? ' foco' : ''); if (o.c !== c) { o.c = o.e.className = c; o.w = 0; }
      const s = palco.naTela(p, p === foco ? 3.95 : 3.7); if (!s) { o.e.style.visibility = 'hidden'; continue; }
      if (!o.w) o.w = o.e.offsetWidth || 120; const h = p === foco ? 88 : ALT; caixas.push({ o, px: s.x, py: s.y + 26, x: s.x, y: s.y - h - 8, w: o.w, h, a: s.y - h });
    }
    const W = vertical ? 1080 : 1450, TOPO = vertical ? 640 : 180, BASE = vertical ? 1452 : 1040, k = 1 - Math.exp(-10 * dt), lim = (v, a, b) => Math.max(a, Math.min(b, v));
    for (const c of caixas) { const o = c.o; c.tx = lim(c.x, c.w / 2 + 8, W - c.w / 2 - 8); c.ty = foco ? c.y : lim(c.y, TOPO, BASE - c.h); if (o.x == null || Math.abs(o.x - c.tx) + Math.abs(o.y - c.ty) > 420) { o.x = c.tx; o.y = c.ty; } c.x = o.x + (c.tx - o.x) * k; c.y = o.y + (c.ty - o.y) * k; }
    if (!foco) {
      const bate = (a, b) => [(a.w + b.w) / 2 + 6 - Math.abs(a.x - b.x), ALT + 5 - Math.abs(a.y - b.y)];
      for (let v = 0; v < 40; v++) { let bateu = false; for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) { const a = caixas[i], b = caixas[j], [dx, dy] = bate(a, b); if (dx > 0 && dy > 0) { bateu = true; if (dx < dy * 1.2) { const s = (a.x < b.x ? -1 : 1) * dx / 2; a.x += s; b.x -= s; } else { const s = (a.y < b.y || (a.y === b.y && i < j) ? -1 : 1) * dy / 2; a.y += s; b.y -= s; } } } for (const c of caixas) { c.x = lim(c.x, c.w / 2 + 8, W - c.w / 2 - 8); c.y = lim(c.y, TOPO, BASE - c.h); } if (!bateu) break; }
      // sobrou alguma encostada: vai para o lugar livre mais próximo
      const postas = []; for (const c of caixas) { if (postas.some((q) => { const [dx, dy] = bate(c, q); return dx > 0.5 && dy > 0.5; })) { let m = null, md = 1e9; for (let y = TOPO; y <= BASE - c.h; y += 21) for (let x = c.w / 2 + 8; x <= W - c.w / 2 - 8; x += 24) { const d = Math.hypot(x - c.tx, y - c.ty); if (d < md && !caixas.some((q) => q !== c && Math.abs(q.x - x) < (q.w + c.w) / 2 + 6 && Math.abs(q.y - y) < ALT + 5)) { md = d; m = [x, y]; } } if (m) [c.x, c.y] = m; } postas.push(c); }
    }
    const g = fios.getContext('2d'); fios.width = vertical ? 1080 : 1920; fios.height = vertical ? 1920 : 1080; g.strokeStyle = '#101a33'; g.lineWidth = 5; g.beginPath();
    for (const c of caixas) { const o = c.o; o.x = c.x; o.y = c.y; o.e.style.visibility = ''; o.e.style.transform = `translate(${(o.x - c.w / 2).toFixed(1)}px,${o.y.toFixed(1)}px)`; if (!foco) { g.moveTo(o.x, o.y + c.h / 2); g.lineTo(c.px, c.py); } }
    g.stroke(); plaquinhas.caixas = caixas;
  }
  const fios = $('#fios'), giro = { t: 0, i: 0, l: [], txt: '' }; let bip = 0;
  function textos(dt) {
    const s = Math.ceil(jogo.relogio), T = $('#tempo'); muda(T, jogo.fase === 'revelacao' ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); const corre = jogo.fase === 'final' && s <= 10 && s > 0; if (jogo.apurando !== contando) { contando = jogo.apurando; if (contando) ordem('conta'); } T.classList.toggle('corre', corre); if (corre && s !== bip) { bip = s; Som.tocar('tique'); }
    const l = placar(); plaquinhas(dt, l);
    const c = jogo.c.curtidasPorChuva; muda($('#milho span'), jogo.curtidas < c ? 'Curtidas para chover milho' : jogo.fase === 'jogo' ? 'Vai chover milho!' : 'Milho guardado'); muda($('#milho b'), `${Math.min(jogo.curtidas, c)}/${c}`); $('#milho i').style.width = Math.min(100, 100 * jogo.curtidas / c) + '%';
    if ((giro.t -= dt) < 0) {
      giro.t = 2.6; const f = jogo.fila, nf = new Set(f); novos = novos.filter((x) => nf.has(x.id)); let l;
      if (novos.length) { const x = novos.splice(0, 2); l = x.map((e) => e.id); giro.txt = 'Chegou: '; } else { l = f.slice(giro.i % (f.length || 1), giro.i % (f.length || 1) + 2); giro.i = f.length ? (giro.i + 2) % (f.length + (f.length % 2)) : 0; giro.txt = ''; } giro.l = l;
    }
    const nomes = giro.l.map((id) => jogo.pessoas.get(id)).filter(Boolean).map((p) => p.nome).join(', '), n = jogo.fila.length, ch = n + giro.txt + nomes;
    if (ch !== textos.ch) { textos.ch = ch; $('#fila').replaceChildren(document.createTextNode(n ? `Na fila: ${n}` : 'Fila vazia'), el('small', '', n && nomes ? giro.txt + nomes : 'comente e entre')); }
    if ((some -= dt) < 0) $('#aviso').classList.remove('on'); if ((someP -= dt) < 0) $('#presente').classList.remove('on');
    if (jogo.fase === 'revelacao') revelacao();
  }

  // ---------- relógio ----------
  let antes = performance.now(); const P = 1 / 30; let resto = 0;
  function andar(s) { resto += s; while (resto >= P) { resto -= P; sim.passo(P); if (!(real && parou)) jogo.passo(P); } }
  function quadroNovo(agora) { const dt = Math.min(0.5, (agora - antes) / 1000); antes = agora; if (!LIVE.parado) { andar(dt * vel); palco.quadro(Math.min(0.1, dt * vel)); textos(Math.min(0.1, dt * vel)); } requestAnimationFrame(quadroNovo); }
  const LIVE = (window.LIVE = { plaquinhas, jogo, palco, sim, parado: false, receber, // para os testes: anda s segundos de uma vez e desenha
    passar(s) { palco.cego = true; for (let t = 0; t < s - 1e-6; t += 0.1) { andar(0.1); palco.quadro(0.1); textos(0.1); } palco.cego = false; }, pular(s) { this.passar(s); palco.quadro(0.001); } });
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; const k = e.key.toLowerCase();
    if (k === 'p') simular(!simOn); else if (k === 'v') { vertical = !vertical; ajustar(); } else if (k === 'm') Som.mudo(); else if (k === 'h') $('#ajuda').classList.toggle('on');
    else if (k === 'f') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } else if (k === 'n') jogo.pular();
    else if (k === 'l') jogo.curtida({ quantidade: 10 }); else if (k === 'g') { const p = jogo.pombos.find((x) => x.vivo && !x.coroa && !x.casa); if (p) jogo.presente({ autor: { id: p.id, nome: p.nome } }); }
  });
  $('#some').addEventListener('submit', (e) => { e.preventDefault(); const i = $('#some input'); if (i.value.trim()) jogo.barrarNome(i.value); i.value = ''; });
  // conta ao painel do servidor quem aparece na tela agora
  if (real) setInterval(() => { const ids = new Set([...jogo.pombos.filter((p) => !p.casa).map((p) => p.id), ...jogo.votos.keys(), ...jogo.fila, ...((jogo.resultado && jogo.resultado.acertaram) || []).map((a) => a.id)]); fetch('/tela', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rodada: jogo.rodada, pessoas: [...ids].slice(0, 400).map((id) => jogo.pessoas.get(id)).filter(Boolean).map((p) => ({ id: p.id, nome: p.nome })) }) }).catch(() => {}); }, 2000);
  fase(jogo.fase); mostraFonte(); requestAnimationFrame(quadroNovo);
})();
