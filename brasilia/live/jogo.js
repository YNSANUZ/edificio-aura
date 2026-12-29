// Regras da rodada. Não sabe nada de tela: roda igual no navegador e no Node (testes).
(function (G) {
  const PADRAO = {
    max: 16, min: 10,            // pombos no palco
    tempos: { entrada: 20, jogo: 96, final: 34, revelacao: 15, placar: 13 }, // 2 min 58 s
    folga: 12,                  // no fim o relógio mostra 0:00, mas o voto atrasado ainda entra por estes segundos
    curtidasPorChuva: 25, esperaChuva: 22, chuvaDaCasa: 34, duraChuva: 8.5,
    tregua: 12, entreMortes: [8, 12], raioPista: 6.2, minVivos: 5, curiosos: 3, // inocentes que parecem suspeitos
    ativoPor: 480,               // segundos sem comentar até sair do rodízio
    colado: 0.8,                 // quanto o curioso gruda no assassino
    poupa: 0.25,                 // chance menor de o curioso morrer cedo
    largura: 12.5, fundo: 17,    // meia largura e meia profundidade do palco
  };
  const ORDEM = ['entrada', 'jogo', 'final', 'revelacao', 'placar'];
  const DA_CASA = ['Zé do Milho', 'Dona Penosa', 'Seu Bicudo', 'Tia Farofa', 'Pru da Silva', 'Migalha', 'Asa Norte', 'Asa Sul', 'Candango', 'Pipoca', 'Farelo', 'Rasante', 'Penacho', 'Poleiro', 'Quero-Pão', 'Beirute'];

  function sorteador(semente) { // mulberry32
    let a = semente >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  class Jogo {
    constructor(op = {}) {
      this.c = { ...PADRAO, ...op, tempos: { ...PADRAO.tempos, ...(op.tempos || {}) } };
      this.r = sorteador(op.semente == null ? (Math.random() * 2 ** 32) : op.semente);
      this.ouvintes = {};
      this.pessoas = new Map(); this.fila = []; this.barrados = new Set(op.barrados || []); this.barradosNome = new Set(); this.fora = new Set();
      this.pombos = []; this.votos = new Map();
      this.t = 0; this.rodada = 0; this.curtidas = 0; this.visitante = 0;
      this.assassino = null; this.resultado = null; this.chuva = null;
      this.comecar();
    }
    on(n, f) { (this.ouvintes[n] ||= []).push(f); return this; }
    diz(n, e = {}) { for (const f of this.ouvintes[n] || []) f(e); }
    entre(a, b) { return a + this.r() * (b - a); }
    um(l) { return l[Math.floor(this.r() * l.length)]; }
    get vivos() { return this.pombos.filter((p) => p.vivo); }
    get relogio() { return Math.max(0, this.resta - (this.fase === 'final' ? this.c.folga : 0)); }
    get apurando() { return this.fase === 'final' && this.relogio <= 0; }
    get resta() { return Math.max(0, this.c.tempos[this.fase] - this.tf); }

    // ---------- público ----------
    pessoa(autor) {
      let p = this.pessoas.get(autor.id);
      if (!p) {
        let nome = this.barrados.has(autor.id) || this.barradosNome.has(G.Nomes.seco(String(autor.nome)).replace(/^@/, '').trim()) ? null : G.Nomes.limpar(autor.nome);
        if (!nome) nome = 'Visitante ' + (++this.visitante);
        p = { id: autor.id, nome, cru: String(autor.nome || ''), jogou: -1 };
        this.pessoas.set(autor.id, p);
      }
      p.visto = this.t;
      return p;
    }
    comentario(e) {
      if (!e.autor) return;
      const t = G.Nomes.seco(String(e.texto || ''));
      if (/\bsair d[oa] (jogo|live|nave)\b/.test(t)) return this.sair(e.autor.id);
      if (this.fora.has(e.autor.id)) { if (!/\bpomb[oa]s?\b/.test(t)) return; this.fora.delete(e.autor.id); }
      const p = this.pessoa(e.autor);
      this.chamar(p);
      const n = G.Nomes.lerVoto(e.texto, this.c.max) || G.Nomes.lerNome(e.texto, this.vivos);
      if (n && (this.fase === 'jogo' || this.fase === 'final')) {
        const alvo = this.pombos.find((q) => q.num === n && q.vivo);
        if (alvo) {
          const antes = this.votos.get(p.id);
          if (!antes || antes.num !== n) { this.votos.set(p.id, { num: n, t: this.t, nome: p.nome }); this.diz('voto', { id: p.id, nome: p.nome, num: n }); }
        }
      }
    }
    chamar(p) {
      if (this.pombos.some((q) => q.id === p.id) || this.fila.includes(p.id)) return;
      if (this.fase === 'entrada' && this.pombos.length < this.c.max && !this.fila.length) return this.pousar(p);
      this.fila.push(p.id);
      this.diz('fila', { id: p.id, nome: p.nome, lugar: this.fila.length });
    }
    curtida(e) {
      const q = Math.max(0, Number(e.quantidade) || 0);
      this.curtidas = Math.min(this.curtidas + q, this.c.curtidasPorChuva * 2);
    }
    // presente é só enfeite: coroa e confete. Não muda sorteio, voto nem quem morre.
    presente(e) {
      if (!e.autor || this.fora.has(e.autor.id)) return;
      const p = this.pessoa(e.autor); this.chamar(p); p.coroa = this.rodada;
      const q = this.pombos.find((x) => x.id === p.id); if (q) q.coroa = true;
      this.diz('presente', { id: p.id, nome: p.nome, num: q && q.vivo ? q.num : null });
    }
    // a pessoa pediu para sair: o pombo dela vira da casa, e voto, fila e lista somem. Volta se comentar "pombo".
    sair(id) {
      this.fora.add(id); this.pessoas.delete(id); this.votos.delete(id); this.fila = this.fila.filter((x) => x !== id);
      const usados = new Set(this.pombos.map((p) => p.nome)); for (const q of this.pombos) if (q.id === id) { q.id = 'casa:saiu' + q.num; q.casa = true; q.nome = DA_CASA.find((n) => !usados.has(n)) || 'Pombo'; }
      if (this.resultado) this.resultado.acertaram = this.resultado.acertaram.filter((a) => a.id !== id);
      this.diz('escondeu', { id });
    }
    // procura pelo nome da tela ou pelo nome original; devolve quantas pessoas escondeu
    barrarNome(nome) {
      const lim = (x) => G.Nomes.seco(String(x || '')).replace(/^@/, '').trim(), q = lim(nome); if (!q) return 0;
      const l = [...this.pessoas.values()].filter((p) => lim(p.nome) === q || lim(p.cru) === q); if (!l.length) this.barradosNome.add(q); // ainda não chegou: já entra escondida
      l.forEach((p) => this.barrar(p.id)); return l.length;
    }
    // o Bruno clica na plaquinha: o nome vira "Visitante N" até o fim da live, em TODOS os lugares da tela
    barrar(id) {
      if (String(id).startsWith('casa:')) return; this.barrados.add(id);
      const nome = 'Visitante ' + (++this.visitante), p = this.pessoas.get(id);
      if (p) p.nome = nome;
      for (const q of this.pombos) if (q.id === id) q.nome = nome;
      const v = this.votos.get(id); if (v) v.nome = nome;
      if (this.resultado) for (const a of this.resultado.acertaram) if (a.id === id) a.nome = nome;
      this.diz('escondeu', { id });
    }

    // ---------- rodada ----------
    mudar(fase) { this.fase = fase; this.tf = 0; this.diz('fase', { fase }); }
    comecar() {
      this.rodada++;
      const ativos = [...this.pessoas.values()].filter((p) => this.t - p.visto < this.c.ativoPor);
      const naFila = new Set(this.fila), vale = new Set(ativos.map((p) => p.id));
      // rodízio: primeiro quem esperou na fila, depois quem está há mais tempo sem jogar
      const resto = ativos.filter((p) => !naFila.has(p.id)).map((p) => [p, this.r()]).sort((a, b) => a[0].jogou - b[0].jogou || a[1] - b[1]).map((x) => x[0].id);
      const ordem = [...this.fila.filter((id) => vale.has(id)), ...resto];
      this.pombos = []; this.votos.clear(); this.assassino = null; this.resultado = null; this.chuva = null;
      this.numeros = Array.from({ length: this.c.max }, (_, i) => i + 1);
      this.fila = ordem.slice(this.c.max);
      for (const [id, p] of this.pessoas) if (this.t - p.visto > 1800) this.pessoas.delete(id);
      this.mudar('entrada');
      ordem.slice(0, this.c.max).forEach((id, i) => this.pousar(this.pessoas.get(id), i * 0.12));
    }
    pousar(p, atraso = 0) {
      const lim = this.c, num = this.numeros.shift();
      const q = {
        num, id: p.id, nome: p.nome, casa: !!p.casa, vivo: true, variante: Math.floor(this.r() * 10),
        x: this.entre(-1, 1) * lim.largura * 0.92, z: this.entre(-1, 1) * lim.fundo * 0.92, y: 14 + atraso * 12, yaw: this.entre(-3.1, 3.1),
        vel: 0, anim: 'voar', coroa: p.coroa === this.rodada, ia: { m: 'pousar', t: 0 },
      };
      for (let k = 0; k < 14 && this.pombos.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 4); k++) { q.x = this.entre(-1, 1) * lim.largura * 0.92; q.z = this.entre(-1, 1) * lim.fundo * 0.92; }
      if (!p.casa) p.jogou = this.rodada;
      this.pombos.push(q); this.diz('entrou', q);
      return q;
    }
    passo(dt) {
      this.t += dt; this.tf += dt;
      const lento = this.fase === 'revelacao' ? 0.22 : 1;
      this.mundo(dt * lento);
      if (this.tf >= this.c.tempos[this.fase]) this.virar();
    }
    virar() {
      if (this.fase === 'entrada') {
        const casa = DA_CASA.map((n) => [n, this.r()]).sort((a, b) => a[1] - b[1]);
        while (this.pombos.length < this.c.min) { const n = casa.pop()[0]; this.pousar({ id: 'casa:' + n, nome: n, casa: true }); }
        this.assassino = this.um(this.pombos); // qualquer um, com a mesma chance
        // curiosos: andam atrás do bando e também se atrasam no milho. A diferença: não estão em TODAS as mortes.
        const outros = this.pombos.filter((p) => p !== this.assassino);
        for (let k = 0; k < this.c.curiosos && outros.length > 4; k++) outros.splice(Math.floor(this.r() * outros.length), 1)[0].curioso = true;
        this.proxMorte = this.t + this.c.tregua + this.entre(0, 3); this.ultimaChuva = this.t - this.c.chuvaDaCasa + 22;
        this.mudar('jogo');
      } else if (this.fase === 'jogo') this.mudar('final');
      else if (this.fase === 'final') this.revelar();
      else if (this.fase === 'revelacao') this.mudar('placar');
      else this.comecar();
    }
    pular() { this.virar(); }
    placar() {
      const m = new Map();
      for (const v of this.votos.values()) { const o = m.get(v.num) || { num: v.num, votos: 0, t: 0 }; o.votos++; o.t = Math.max(o.t, v.t); m.set(v.num, o); }
      return [...m.values()].map((o) => ({ ...o, nome: this.pombos.find((p) => p.num === o.num).nome })).sort((a, b) => b.votos - a.votos || a.t - b.t);
    }
    revelar() {
      const pl = this.placar(), alvo = pl.length ? this.pombos.find((p) => p.num === pl[0].num) : null, a = this.assassino;
      const acertaram = [...this.votos].filter(([, v]) => v.num === a.num).sort((x, y) => x[1].t - y[1].t).map(([id, v]) => ({ id, nome: v.nome }));
      this.resultado = { alvo, assassino: a, pegou: alvo === a, acertaram, votantes: this.votos.size, votosAlvo: pl.length ? pl[0].votos : 0 };
      this.chuva = null;
      for (const p of this.vivos) p.ia = { m: 'parar', t: this.entre(0, 2) };
      this.mudar('revelacao'); this.diz('resultado', this.resultado);
    }

    // ---------- pombos ----------
    destino(p) {
      const c = this.c;
      if (p.curioso && this.assassino.vivo && this.r() < this.c.colado) { const a = this.r() * 6.28, o = this.assassino; return this.dentro({ x: o.x + Math.cos(a) * 3, z: o.z + Math.sin(a) * 3 }); }
      // quase metade dos passeios é até perto de outro pombo: andar atrás de alguém não entrega ninguém
      if (this.r() < 0.45) { const o = this.um(this.vivos); if (o !== p) { const a = this.r() * 6.28; return this.dentro({ x: o.x + Math.cos(a) * 2.4, z: o.z + Math.sin(a) * 2.4 }); } }
      return { x: this.entre(-c.largura, c.largura), z: this.entre(-c.fundo, c.fundo) };
    }
    dentro(q) { const c = this.c; q.x = Math.max(-c.largura, Math.min(c.largura, q.x)); q.z = Math.max(-c.fundo, Math.min(c.fundo, q.z)); return q; }
    perto(v, raio) { return this.vivos.filter((p) => p !== v && Math.hypot(p.x - v.x, p.z - v.z) <= raio); }

    mundo(dt) {
      if (this.fase === 'jogo') { this.cuidarChuva(dt); this.cacar(); }
      for (const p of this.pombos) if (p.vivo) this.pensar(p, dt);
      // ninguém ocupa o mesmo lugar
      const v = this.vivos;
      for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
        const a = v[i], b = v[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, falta = 3.1 - d;
        if (falta > 0 && a.y < 1 && b.y < 1) { const f = Math.min(falta * 0.5, 3 * dt) / d; a.x -= dx * f; a.z -= dz * f; b.x += dx * f; b.z += dz * f; this.dentro(a); this.dentro(b); }
      }
    }
    ir(p, alvo, vel, dt) {
      const dx = alvo.x - p.x, dz = alvo.z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.35) { p.vel = 0; return true; }
      const quer = Math.atan2(-dx, -dz); let g = quer - p.yaw; g = Math.atan2(Math.sin(g), Math.cos(g));
      p.yaw += Math.max(-7 * dt, Math.min(7 * dt, g));
      const s = Math.min(vel * dt * (Math.abs(g) > 1.6 ? 0.35 : 1), d);
      p.x += dx / d * s; p.z += dz / d * s; p.vel = vel;
      return false;
    }
    pensar(p, dt) {
      const i = p.ia; i.t -= dt;
      if (i.m === 'pousar') { p.y = Math.max(0, p.y - 11 * dt); p.anim = 'voar'; if (p.y <= 0) { p.ia = { m: 'parar', t: this.entre(0.4, 2) }; } return; }
      if (i.m === 'susto') {
        p.anim = 'voar'; const u = 1 - Math.max(0, i.t) / i.dur; p.y = Math.sin(Math.PI * Math.min(1, u)) * 2.6;
        this.ir(p, i.alvo, 8, dt); if (i.t <= 0) { p.y = 0; p.ia = { m: 'parar', t: this.entre(0.5, 2) }; } return;
      }
      if (i.m === 'milho') return this.comer(p, i, dt);
      if (i.m === 'caca') { // anda como os outros, só um pouco mais decidido
        const v = i.vitima; p.anim = 'andar';
        if (!v.vivo || i.t <= 0 || this.fase !== 'jogo') { p.ia = { m: 'parar', t: 1 }; return; }
        if (Math.hypot(v.x - p.x, v.z - p.z) > 3.2) this.ir(p, v, 3.7, dt); else { p.vel = 0; p.anim = 'parar'; }
        return;
      }
      if (i.m === 'andar') { p.anim = 'andar'; if (this.ir(p, i.alvo, i.vel, dt) || i.t <= 0) p.ia = { m: this.r() < 0.45 ? 'ciscar' : 'parar', t: this.entre(0.9, 3.6) }; return; }
      p.vel = 0; p.anim = i.m === 'ciscar' ? 'bicar' : 'parar';
      if (i.t <= 0) p.ia = { m: 'andar', t: 9, vel: this.entre(2.4, 3.8), alvo: this.destino(p) };
    }

    // ---------- milho: comem todos; o assassino chega atrasado e vigia mais do que come ----------
    cuidarChuva(dt) {
      const c = this.c, passou = this.t - this.ultimaChuva;
      if (this.chuva) { this.chuva.resta -= dt; if (this.chuva.resta <= 0) this.fimChuva(); return; }
      const cheia = this.curtidas >= c.curtidasPorChuva;
      if (this.resta < c.duraChuva + 1 || !(cheia && passou > c.esperaChuva || passou > c.chuvaDaCasa)) return;
      if (cheia) this.curtidas -= c.curtidasPorChuva;
      const o = { x: this.entre(-0.3, 0.3) * c.largura, z: this.entre(-0.4, 0.4) * c.fundo };
      this.chuva = { ...o, resta: c.duraChuva, publico: cheia };
      const v = this.vivos.map((p) => [p, this.r()]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
      v.forEach((p, k) => {
        const a = k * 2.4, d = 1.8 + 1.75 * Math.sqrt(k); const mau = p === this.assassino;
        const distraido = !mau && this.r() < (p.curioso ? 0.8 : 0.12); // de vez em quando um inocente também demora
        p.ia = { m: 'milho', t: 0, alvo: this.dentro({ x: o.x + Math.cos(a) * d, z: o.z + Math.sin(a) * d }), atraso: mau || distraido ? this.entre(1.1, 2.2) : this.entre(0, 0.6), come: this.entre(0.5, 1.5), olhou: 0, comeu: 0, lento: mau || distraido, vigia: mau ? this.r() < 0.9 : p.curioso && this.r() < 0.7 };
      });
      this.diz('chuva', this.chuva);
    }
    comer(p, i, dt) {
      if (i.atraso > 0) { i.atraso -= dt; p.vel = 0; p.anim = 'olhar'; return; }
      if (!i.chegou) { p.anim = 'andar'; i.anda = (i.anda || 0) + dt; if (!this.ir(p, i.alvo, 7.5, dt) && i.anda < 4) return; i.chegou = true; i.bicando = true; i.vez = i.come; }
      p.vel = 0; i.vez -= dt;
      if (i.vez <= 0) { i.bicando = !i.bicando; i.vez = i.vigia ? (i.bicando ? this.entre(0.6, 1.1) : this.entre(0.8, 1.4)) : (i.bicando ? this.entre(1.2, 2.4) : this.entre(0.25, 0.8)); }
      if (i.bicando) i.comeu += dt; else i.olhou += dt;
      p.anim = i.bicando ? 'bicar' : 'olhar';
    }
    fimChuva() {
      const lentos = [], vigias = [];
      for (const p of this.vivos) if (p.ia.m === 'milho') {
        if (p.ia.lento) lentos.push(p.num);
        if (p.ia.olhou / (p.ia.olhou + p.ia.comeu + 0.01) > 0.38) vigias.push(p.num);
        p.ia = { m: 'parar', t: this.entre(0.2, 2) };
      }
      this.chuva = null; this.ultimaChuva = this.t; this.proxMorte = Math.max(this.proxMorte, this.t + 3);
      this.diz('fimChuva', { lentos, vigias }); // só o que dá para ver na tela
    }

    // ---------- o assassino ----------
    cacar() {
      const a = this.assassino, v = this.vivos;
      if (this.chuva || this.t < this.proxMorte || v.length <= this.c.minVivos || this.resta < 1.5) return;
      const pede = v.length > 7 ? 2 : 1; // só ataca com mais gente por perto, para sobrar dúvida
      if (a.ia.m === 'caca') {
        const w = a.ia.vitima;
        if (w.vivo && Math.hypot(w.x - a.x, w.z - a.z) < 3.9 && this.perto(w, this.c.raioPista).length > pede) this.matar(w);
        return;
      }
      if (a.ia.m === 'susto') return;
      const l = v.filter((p) => p !== a).map((p) => [p, (this.perto(p, this.c.raioPista).filter((o) => o !== a).length >= pede ? 1 : 0.05) * (p.curioso ? this.c.poupa : 1) / (4 + Math.hypot(p.x - a.x, p.z - a.z))]);
      let s = this.r() * l.reduce((x, y) => x + y[1], 0);
      const alvo = (l.find((x) => (s -= x[1]) <= 0) || l[0])[0];
      a.ia = { m: 'caca', t: 7, vitima: alvo };
    }
    matar(v) {
      const perto = this.perto(v, this.c.raioPista);
      v.vivo = false; this.proxMorte = this.t + this.entre(...this.c.entreMortes);
      for (const [id, o] of this.votos) if (o.num === v.num) this.votos.delete(id); // quem votou nele pode votar de novo
      for (const p of perto) { const a = Math.atan2(p.z - v.z, p.x - v.x) + this.entre(-0.7, 0.7), d = this.entre(4, 7), dur = this.entre(0.9, 1.3); p.ia = { m: 'susto', t: dur, dur, alvo: this.dentro({ x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d }) }; }
      this.diz('morte', { id: v.id, pombo: v, num: v.num, nome: v.nome, x: v.x, z: v.z, perto: perto.map((p) => p.num) });
    }
  }
  G.Jogo = Jogo; G.sorteador = sorteador; G.FASES = ORDEM;
})(typeof window === 'undefined' ? globalThis : window);
