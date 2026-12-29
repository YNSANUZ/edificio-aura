// Desenho em 3D: cenário, pombos, penas, frango, milho e câmera. Só lê o jogo; não decide nada.
(function () {
  const T = window.THREE, { PI, sin, cos, max, min, abs, random } = Math;
  const lerp = (a, b, k) => a + (b - a) * k, trava = (v, a, b) => max(a, min(b, v)), suave = (u) => u * u * (3 - 2 * u);
  const cor = (h) => new T.Color(h);
  const PLUMAS = [ // cinza (o mais comum), escuro, branco, marrom
    { corpo: '#9fabbf', asa: '#b4bdcc', faixa: '#3b4252', cabeca: '#6b7891', cauda: '#6d788c', brilho: 1 },
    { corpo: '#59637a', asa: '#69738a', faixa: '#23262f', cabeca: '#40485c', cauda: '#3a4152', brilho: 1 },
    { corpo: '#efeee9', asa: '#e2e1db', faixa: '#b9b6ad', cabeca: '#f7f6f2', cauda: '#d5d2c9', brilho: 0.25 },
    { corpo: '#b28a70', asa: '#c39e84', faixa: '#6b4635', cabeca: '#8d604a', cauda: '#80573f', brilho: 0.4 },
  ];
  const variante = (v) => (v <= 4 ? 0 : v <= 6 ? 1 : v <= 7 ? 2 : 3);

  // casca lisa ao longo de uma linha: s = [x, y, z, raioX, raioAltura]
  let QD = 1; // qualidade: a plateia usa malha simples
  function casca(s, aneis, lados, pinta) {
    aneis = Math.ceil(aneis * QD); lados = Math.ceil(lados * QD);
    const c = new T.CatmullRomCurve3(s.map((q) => new T.Vector3(q[0], q[1], q[2]))), rr = new T.CatmullRomCurve3(s.map((q) => new T.Vector3(q[3], q[4], 0)));
    const pos = [], col = [], idx = [], k = new T.Color(), X = new T.Vector3(1, 0, 0), n = new T.Vector3();
    for (let i = 0; i <= aneis; i++) {
      const u = i / aneis, p = c.getPoint(u), r = rr.getPoint(u), t = c.getTangent(u); n.crossVectors(t, X).normalize();
      for (let j = 0; j < lados; j++) {
        const a = j / lados * 2 * PI, cx = cos(a) * max(r.x, 0.001), cy = sin(a) * max(r.y, 0.001);
        pos.push(p.x + cx, p.y + n.y * cy, p.z + n.z * cy); pinta(k, u, sin(a) * Math.sign(n.y || 1), cos(a)); col.push(k.r, k.g, k.b);
        if (i < aneis) { const A = i * lados + j, B = i * lados + (j + 1) % lados, C = A + lados, D = B + lados; idx.push(A, B, C, B, D, C); }
      }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, side: T.DoubleSide });
  const liso = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
  const PRETO = liso('#18191e', { roughness: 0.25 }), ROSA = liso('#e0716a'), BICO = liso('#4a4550'), CERA = liso('#efece6'), IRIS = liso('#f08a24'), OURO = liso('#ffc62e', { metalness: 0.5, roughness: 0.3, emissive: '#7a4a00' });
  const BOLA = new T.SphereGeometry(0.5, 16, 12), CUBO = new T.BoxGeometry(1, 1, 1), CANO = new T.CylinderGeometry(0.5, 0.5, 1, 10), CONE = new T.ConeGeometry(0.5, 1, 10);
  const geos = {};
  function geometrias(v) {
    const chave = v + (QD < 1 ? 'b' : ''); if (geos[chave]) return geos[chave];
    const pele = v === 'pelado', P = pele ? { corpo: '#f2b7a0', asa: '#f2b7a0', faixa: '#e59c86', cabeca: '#f4bfa9', cauda: '#efac95', brilho: 0 } : PLUMAS[v];
    const c = Object.fromEntries(Object.entries(P).map(([k, x]) => [k, typeof x === 'string' ? cor(x) : x])), verde = cor('#2fa37c'), roxo = cor('#8a4fb0');
    const pesc = (k, u, alto) => { k.copy(c.cabeca); const b = trava(1 - abs(u - 0.2) / 0.28, 0, 1) * 0.85 * c.brilho; k.lerp(alto > 0.1 ? verde : roxo, b); };
    const corpo = casca([[0, 2.02, -1.12, 0.04, 0.04], [0, 1.9, -1.0, 0.5, 0.46], [0, 1.68, -0.62, 0.74, 0.72], [0, 1.5, 0, 0.84, 0.8], [0, 1.46, 0.7, 0.76, 0.68], [0, 1.52, 1.4, 0.48, 0.4], [0, 1.6, 1.95, 0.16, 0.14]], 26, 22, (k, u, alto) => { k.copy(c.corpo); if (u < 0.3) k.lerp(alto > 0 ? verde : roxo, (0.3 - u) * 1.7 * c.brilho); if (alto < -0.5) k.lerp(cor('#ffffff'), 0.14); });
    const cabeca = casca([[0, -0.5, 0.42, 0.56, 0.5], [0, -0.05, 0.12, 0.54, 0.5], [0, 0.42, -0.13, 0.4, 0.38], [0, 0.78, -0.25, 0.36, 0.36], [0, 1.02, -0.32, 0.385, 0.4], [0, 1.24, -0.34, 0.27, 0.29], [0, 1.36, -0.34, 0.03, 0.03]], 24, 20, pesc);
    const cauda = casca([[0, 1.62, 1.2, 0.3, 0.12], [0, 1.6, 1.9, 0.42, 0.08], [0, 1.52, 2.6, 0.56, 0.05], [0, 1.49, 2.78, 0.52, 0.02]], 10, 14, (k, u) => k.copy(u > 0.72 && u < 0.93 ? c.faixa : c.cauda));
    // asa fechada: gota achatada colada no corpo, com as duas faixas escuras do pombo de rua
    const asa = casca([[0, 0, -0.55, 0.05, 0.12], [0.08, -0.12, -0.2, 0.13, 0.5], [0.08, -0.22, 0.5, 0.14, 0.56], [0, -0.16, 1.2, 0.1, 0.38], [-0.12, -0.08, 1.9, 0.05, 0.14], [-0.16, -0.06, 2.15, 0.02, 0.03]], 26, 14, (k, u) => k.copy((u > 0.5 && u < 0.565) || (u > 0.65 && u < 0.71) || u > 0.86 ? c.faixa : c.asa));
    const aberta = new T.BufferGeometry(); { // asa aberta em leque
      const p = [], q = [], B = 9; const kk = new T.Color();
      for (let i = 0; i < B; i++) { const a = i / B, b = (i + 1) / B, X = (u) => u * 3.1, fr = (u) => -0.55 + 0.35 * sin(u * PI * 0.8) * -1 + u * 0.25, tr = (u) => 0.95 - u * u * 0.7; const y = (u) => 0.25 * sin(u * PI);
        for (const [x, z, s] of [[a, 0, 0], [b, 0, 0], [a, 1, 1], [b, 0, 0], [b, 1, 1], [a, 1, 1]]) { p.push(X(x), y(x), z ? tr(x) + (i % 2 ? 0.1 : 0) : fr(x)); kk.copy(s ? c.faixa : c.asa); q.push(kk.r, kk.g, kk.b); } }
      aberta.setAttribute('position', new T.Float32BufferAttribute(p, 3)); aberta.setAttribute('color', new T.Float32BufferAttribute(q, 3)); aberta.computeVertexNormals();
    }
    return (geos[chave] = { corpo, cabeca, cauda, asa, aberta });
  }

  // um pombo inteiro numa malha só, para a plateia (quem está na fila)
  function inteiro(v) {
    QD = 0.42; const G = geometrias(v); QD = 1; const pos = [], nor = [], col = [], idx = [], p = new T.Vector3(), M = new T.Matrix4();
    const poe = (g, m, c) => { const q = g.clone().applyMatrix4(m), n = pos.length / 3, a = q.attributes; for (let i = 0; i < a.position.count; i++) { pos.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); nor.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); c ? col.push(c.r, c.g, c.b) : col.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); } if (q.index) for (const i of q.index.array) idx.push(n + i); else for (let i = 0; i < a.position.count; i++) idx.push(n + i); };
    const em = (x, y, z, sx = 1, sy = 1, sz = 1) => M.compose(p.set(x, y, z), new T.Quaternion(), new T.Vector3(sx, sy, sz)).clone(), cano = new T.CylinderGeometry(0.5, 0.5, 1, 5), rosa = cor('#e0716a'), preto = cor('#18191e');
    poe(G.corpo, em(0, 0, 0)); poe(G.cauda, em(0, 0, 0)); poe(G.cabeca, em(0, 1.95, -0.72)); poe(G.asa, em(0.72, 1.85, -0.1)); poe(G.asa, em(-0.72, 1.85, -0.1)); // asa é fina: não precisa espelhar
    for (const x of [-1, 1]) { poe(cano, em(x * 0.36, 0.42, 0.05, 0.14, 0.84, 0.14), rosa); poe(CUBO, em(x * 0.36, 0.05, -0.1, 0.4, 0.08, 0.6), rosa); poe(CUBO, em(x * 0.35, 3.01, -1.2, 0.08, 0.16, 0.16), preto); } poe(CUBO, em(0, 2.85, -1.6, 0.16, 0.14, 0.4), cor('#4a4550'));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  }

  class Pombo3D {
    constructor(p) {
      this.p = p; this.g = new T.Group(); this.fase = random() * 6; this.bica = this.voa = this.mov = 0; this.olha = 0; this.olhaPara = 0; this.troca = 0; this.escala = 0.01;
      const G = geometrias(variante(p.variante)); this.G = G;
      const m = (geo, pai, s = true) => { const x = new T.Mesh(geo, mat); x.castShadow = s; pai.add(x); return x; };
      const b = this.corpo = new T.Group(); this.g.add(b);
      this.mCorpo = m(G.corpo, b); this.mCauda = m(G.cauda, b);
      this.cab = new T.Group(); this.cab.position.set(0, 1.95, -0.72); b.add(this.cab); this.mCab = m(G.cabeca, this.cab);
      const peca = (geo, mt, pai, pos, tam, rot) => { const x = new T.Mesh(geo, mt); x.position.set(...pos); x.scale.set(...tam); if (rot) x.rotation.set(...rot); pai.add(x); return x; };
      this.peca = peca;
      peca(CONE, BICO, this.cab, [0, 0.9, -0.84], [0.2, 0.44, 0.17], [-PI / 2 - 0.2, 0, 0]); peca(BOLA, CERA, this.cab, [0, 0.99, -0.72], [0.2, 0.13, 0.18]);
      this.olhos = []; for (const x of [-1, 1]) { this.olhos.push(peca(BOLA, IRIS, this.cab, [x * 0.33, 1.06, -0.47], [0.13, 0.19, 0.19]), peca(BOLA, PRETO, this.cab, [x * 0.365, 1.06, -0.49], [0.09, 0.1, 0.1])); }
      this.asas = [-1, 1].map((x) => { const q = new T.Group(); q.position.set(x * 0.72, 1.85, -0.1); q.scale.x = x; b.add(q); const f = m(G.asa, q), a = m(G.aberta, q); a.visible = false; return { q, f, a, x }; });
      this.pernas = [-1, 1].map((x) => { const q = new T.Group(); q.position.set(x * 0.36, 0.9, 0.05); this.g.add(q); peca(CANO, ROSA, q, [0, -0.42, 0], [0.13, 0.84, 0.13]); for (const a of [-0.5, 0, 0.5]) peca(CUBO, ROSA, q, [sin(a) * 0.2, -0.86, -cos(a) * 0.2], [0.1, 0.08, 0.46], [0, a, 0]); peca(CUBO, ROSA, q, [0, -0.86, 0.16], [0.1, 0.08, 0.26]); return q; });
      if (p.coroa) this.coroa();
      this.g.rotation.order = 'YXZ';
    }
    coroa() { if (this.temCoroa) return; this.temCoroa = true; const c = new T.Group(); c.position.set(0, 1.42, -0.3); this.peca(CANO, OURO, c, [0, 0, 0], [0.72, 0.2, 0.72]); for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI; this.peca(CONE, OURO, c, [cos(a) * 0.31, 0.22, sin(a) * 0.31], [0.17, 0.28, 0.17]); } this.cab.add(c); }
    disfarce() { // o mesmo par de óculos e o mesmo bigode do jogo
      if (this.mau) return; this.mau = new T.Group(); this.cab.add(this.mau); const q = (...a) => this.peca(...a);
      for (const x of [-1, 1]) {
        q(CUBO, PRETO, this.mau, [x * 0.4, 1.06, -0.42], [0.07, 0.3, 0.4], [0, x * -0.12, 0]); q(CUBO, PRETO, this.mau, [x * 0.24, 1.07, -0.74], [0.36, 0.3, 0.07], [0, x * -0.5, 0]);
        q(BOLA, PRETO, this.mau, [x * 0.2, 0.74, -0.88], [0.46, 0.18, 0.2], [0, 0, x * -0.38]); q(BOLA, PRETO, this.mau, [x * 0.43, 0.72, -0.84], [0.28, 0.11, 0.13], [0, 0, x * 0.55]);
      }
      q(CUBO, PRETO, this.mau, [0, 1.16, -0.8], [0.3, 0.08, 0.08]); this.surge = 0;
    }
    depenar() {
      const G = geometrias('pelado'); this.mCorpo.geometry = G.corpo; this.mCab.geometry = G.cabeca; this.mCauda.visible = false; this.pelado = true;
      for (const a of this.asas) { a.f.geometry = G.asa; a.f.scale.set(0.9, 0.5, 0.45); a.a.visible = false; a.f.visible = true; }
      const c = geos.cueca ||= casca([[0, 1.5, 0.35, 0.86, 0.8], [0, 1.47, 0.7, 0.82, 0.74], [0, 1.5, 1.15, 0.64, 0.57], [0, 1.55, 1.5, 0.45, 0.38]], 10, 20, (k, u, a) => k.set(sin(u * 21) > 0 ? '#ffffff' : '#e63946'));
      const x = new T.Mesh(c, mat); x.castShadow = true; this.corpo.add(x);
    }
    anima(dt, t) {
      const p = this.p, k = 1 - Math.exp(-13 * dt), an = p.anim, voa = an === 'voar' && !this.pelado;
      this.g.position.x += (p.x - this.g.position.x) * (this.ja ? 1 - Math.exp(-20 * dt) : 1); this.g.position.z += (p.z - this.g.position.z) * (this.ja ? 1 - Math.exp(-20 * dt) : 1); this.g.position.y = p.y; this.ja = true;
      let dy = p.yaw - this.g.rotation.y; dy = Math.atan2(sin(dy), cos(dy)); this.g.rotation.y += dy * k;
      this.escala = lerp(this.escala, 1, 1 - Math.exp(-6 * dt)); this.g.scale.setScalar(this.escala);
      this.mov = lerp(this.mov, p.vel > 0.5 && !voa ? 1 : 0, k); this.voa = lerp(this.voa, voa ? 1 : 0, k); this.bica = lerp(this.bica, an === 'bicar' ? 1 : 0, k);
      this.fase += dt * (p.vel > 0.5 ? trava(p.vel, 3, 9) * 2.6 : 0); const f = this.fase, r = t + this.p.num * 1.7;
      if ((this.troca -= dt) < 0) { this.troca = an === 'olhar' ? 0.3 + random() * 0.3 : 0.5 + random() * 1.8; this.olhaPara = an === 'olhar' ? (this.olhaPara > 0 ? -1.25 : 1.25) : (random() - 0.5) * 1.1; }
      this.olha = lerp(this.olha, this.mov > 0.5 || an === 'bicar' ? 0 : this.olhaPara, 1 - Math.exp(-16 * dt));
      this.corpo.position.y = 0.06 * abs(sin(f)) * this.mov; this.corpo.rotation.set(0.35 * this.voa - 0.2 * this.bica, 0, sin(f) * 0.06 * this.mov + (this.pelado ? sin(t * 26) * 0.025 : 0));
      const c = (f / PI) % 1, vai = (c < 0.3 ? c / 0.3 : 1 - (c - 0.3) / 0.7) * 0.4 * this.mov, bic = this.bica * (0.62 + 0.38 * sin(r * 11)), alto = an === 'olhar' ? 0.14 : 0;
      this.cab.position.set(0, 1.95 - bic * 0.5 + alto, -0.72 - vai - bic * 0.45); this.cab.rotation.set(-bic * 1.7, this.olha * (1 - this.bica), 0);
      const ab = this.voa > 0.25; for (const a of this.asas) if (!this.pelado) { a.a.visible = ab; a.f.visible = !ab; a.q.rotation.z = ab ? a.x * (0.2 + 0.95 * sin(r * 25)) : 0; }
      this.pernas.forEach((q, i) => { q.rotation.x = (i ? -1 : 1) * sin(f) * 0.6 * this.mov + this.voa * 0.9; });
      if (this.mau) { this.surge = min(1, this.surge + dt * 2.6); const s = this.surge; const e = s < 1 ? 1 + 0.35 * sin(s * PI) : 1; this.mau.scale.setScalar(max(0.01, s * e)); this.mau.position.y = (1 - suave(s)) * 1.6; }
    }
  }

  class Palco {
    constructor(tela, jogo) {
      this.j = jogo; this.t = 0; this.aves = new Map(); this.frangos = []; this.tremor = 0;
      const r = this.r = new T.WebGLRenderer({ canvas: tela, antialias: true, preserveDrawingBuffer: location.search.includes('foto') }); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.toneMapping = T.NoToneMapping;
      const s = this.s = new T.Scene(); s.background = cor('#a9cdec'); s.fog = new T.Fog('#b9d5ec', 130, 1500);
      s.add(new T.HemisphereLight('#ffffff', '#b8a58c', 1.75)); const d = new T.DirectionalLight('#fff0d2', 2.3); d.position.set(-22, 46, 26); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 5, far: 130 }); d.shadow.bias = -0.0006; d.shadow.normalBias = 0.05; s.add(d);
      this.k = new T.PerspectiveCamera(50, 1, 0.5, 4000); this.olho = new T.Vector3(); this.mira = new T.Vector3();
      this.cenario(); this.particulas(); this.pista(); this.plateia();
      const c = jogo; c.on('morte', (e) => this.morte(e)); c.on('fase', (e) => { if (e.fase === 'entrada') this.limpar(); });
      c.on('presente', (e) => { const p = jogo.pombos.find((x) => x.num === e.num); if (p) { const a = this.aves.get(p); a && a.coroa(); this.confete(p.x, 3, p.z, 40); } });
    }
    cenario() {
      const G = { Block: CUBO, Cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 24).rotateZ(PI / 2), Ball: new T.SphereGeometry(0.5, 14, 10) }, M = new T.Matrix4(), k = new T.Color();
      for (const [forma, l] of Object.entries(window.CENARIO)) for (const vidro of [false, true]) {
        const q = []; for (let i = 0; i < l.length; i += 14) if ((l[i + 13] < 1) === vidro) q.push(i); if (!q.length) continue;
        const m = new T.InstancedMesh(G[forma], new T.MeshLambertMaterial(vidro ? { transparent: true, opacity: 0.45, depthWrite: false } : {}), q.length);
        q.forEach((i, n) => { M.set(...l.slice(i, i + 12), 0, 0, 0, 1); m.setMatrixAt(n, M); m.setColorAt(n, k.setHex(l[i + 12])); });
        m.receiveShadow = true; m.frustumCulled = false; this.s.add(m);
      }
    }
    // plateia: cada pessoa da fila tem um pombo assistindo em volta. São 4 malhas para até 200 pombos.
    plateia() {
      this.N = 200; this.lugar = new Map(); this.grade = [0, 1, 2, 3].map((v) => { const x = new T.InstancedMesh(inteiro(v), new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), this.N / 4); x.frustumCulled = false; const z = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.N / 4; i++) x.setMatrixAt(i, z); this.s.add(x); return x; });
      const l = []; let s = 11; const R = () => (s = s * 16807 % 2147483647) / 2147483647 - 0.5; // lugares: atrás, dos lados e na frente, sem cobrir a arena
      for (let f = 0; f < 3; f++) for (let c = 0; c < 6; c++) l.push([(c - 2.5) * 2.75 + R(), 19.5 + f * 2.6 + R(), [0, 40, 60][f] + c]); // frente: parte de baixo da tela
      for (let c = 0; c < 9; c++) l.push([-19 + c * 2.7 + R(), -18.6 + R() * 0.6, 10 + c]); // atrás, na beira do espelho d'água
      for (let f = 0; f < 6; f++) for (let c = 0; c < 6; c++) l.push([7.5 + c * 2.7 + R(), -18.6 - f * 2.8 + R(), 8 + f * 7 + c]);
      for (let f = 0; f < 6; f++) for (let c = 0; c < 12; c++) for (const d of [-1, 1]) l.push([d * (14.5 + f * 3) + R(), -15.5 + c * 2.9 + R(), 70 + f * 12 + c]); // lados
      this.vagas = l.sort((a, b) => a[2] - b[2]).slice(0, this.N);
    }
    moverPlateia(dt) {
      const fila = this.j.fila, na = new Set(fila), O = this.O; for (const [id, q] of this.lugar) if (!na.has(id)) { q.vai = (q.vai || 0) + dt; if (q.vai > 0.8) { this.lugar.delete(id); O.scale.setScalar(0); O.updateMatrix(); this.grade[q.i % 4].setMatrixAt(q.i >> 2, O.matrix); } } else q.vai = 0;
      if (this.lugar.size < Math.min(fila.length, this.N)) { const uso = new Set([...this.lugar.values()].map((q) => q.i)); let i = 0; for (const id of fila) if (!this.lugar.has(id)) { while (uso.has(i)) i++; if (i >= this.N) break; uso.add(i); this.lugar.set(id, { i, y: 16 + random() * 6, f: random() * 6 }); } }
      for (const q of this.lugar.values()) { const [x, z] = this.vagas[q.i]; q.y = q.vai ? q.y + dt * 20 : max(0, q.y - 13 * dt); const pulo = max(0, sin(this.t * 2.2 + q.f * 7) - 0.9) * 6; O.position.set(x, q.y + pulo, z); O.rotation.set(0.12 * sin(this.t * 1.7 + q.f), Math.atan2(x, z) + 0.35 * sin(this.t * 0.6 + q.f * 3), 0); O.scale.setScalar(0.85); O.updateMatrix(); this.grade[q.i % 4].setMatrixAt(q.i >> 2, O.matrix); }
      const some = this.j.fase === 'revelacao'; for (const g of this.grade) { g.instanceMatrix.needsUpdate = true; g.visible = !some && this.lugar.size > 0; }
    }
    particulas() {
      const pena = casca([[0, 0, -0.5, 0.02, 0.01], [0, 0.03, -0.15, 0.16, 0.02], [0, 0.05, 0.2, 0.14, 0.02], [0, 0, 0.5, 0.02, 0.01]], 8, 6, (k) => k.set('#fff'));
      const cria = (geo, n, m) => { const x = new T.InstancedMesh(geo, m, n); x.castShadow = true; x.frustumCulled = false; x.instanceMatrix.setUsage(T.DynamicDrawUsage); const z = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) { x.setMatrixAt(i, z); x.setColorAt(i, cor('#fff')); } this.s.add(x); return { x, l: Array.from({ length: n }, () => ({ v: 0 })), i: 0 }; };
      this.penas = cria(pena, 420, new T.MeshLambertMaterial({ side: T.DoubleSide })); this.milhos = cria(new T.SphereGeometry(0.24, 8, 6).scale(1, 0.75, 1.25), 170, new T.MeshLambertMaterial({})); this.papel = cria(new T.PlaneGeometry(0.4, 0.6), 260, new T.MeshBasicMaterial({ side: T.DoubleSide }));
      this.O = new T.Object3D();
    }
    solta(b, o, c) { const i = b.i++ % b.l.length; Object.assign(b.l[i] = { rx: random() * 6, ry: random() * 6, rz: random() * 6, g: 0 }, o); b.x.setColorAt(i, c); b.x.instanceColor.needsUpdate = true; }
    soltaPenas(p, n, forca = 1) { const P = PLUMAS[variante(p.variante)], cs = [cor(P.corpo), cor(P.asa), cor(P.cauda), cor(P.corpo)]; for (let i = 0; i < n; i++) { const a = random() * 6.28, f = (1 + random() * 5) * forca; this.solta(this.penas, { x: p.x, y: 1.6 + random(), z: p.z, vx: cos(a) * f, vy: 3 + random() * 7 * forca, vz: sin(a) * f, v: 7 + random() * 6, s: 0.8 + random() * 0.7, tipo: 'pena' }, cs[i % 4]); } }
    confete(x, y, z, n) { const cs = ['#ffc62e', '#2fb872', '#2f6fe4', '#ff5470', '#ffffff'].map(cor); for (let i = 0; i < n; i++) { const a = random() * 6.28, f = 1 + random() * 5; this.solta(this.papel, { x, y, z, vx: cos(a) * f, vy: 7 + random() * 8, vz: sin(a) * f, v: 3.5 + random() * 2, s: 1, tipo: 'papel' }, cs[i % 5]); } }
    pista() { const m = new T.MeshBasicMaterial({ color: '#ff3d2e', transparent: true, opacity: 0, depthWrite: false }), a = this.j.c.raioPista; this.aro = new T.Mesh(new T.RingGeometry(a - 0.35, a, 64).rotateX(-PI / 2), m); this.disco = new T.Mesh(new T.CircleGeometry(a, 64).rotateX(-PI / 2), m.clone()); this.aro.position.y = this.disco.position.y = 0.5; this.s.add(this.aro, this.disco); this.aroT = 0; }
    morte(e) { this.soltaPenas(e.pombo, 46); this.frango(e.x, e.z); this.aroT = 3.6; for (const o of [this.aro, this.disco]) { o.position.x = e.x; o.position.z = e.z; } this.tremor = 0.35; const a = this.aves.get(e.pombo); if (a) { this.s.remove(a.g); this.aves.delete(e.pombo); } }
    frango(x, z) {
      const g = new T.Group(), A = this.assado ||= liso('#ab5c24', { roughness: 0.35 }), C = this.claro ||= liso('#cc7f3a', { roughness: 0.35 }), O = this.osso ||= liso('#f4ecdc');
      const b = (m, p, s, r) => { const q = new T.Mesh(BOLA, m); q.position.set(...p); q.scale.set(...s); if (r) q.rotation.set(...r); q.castShadow = true; g.add(q); };
      const prato = new T.Mesh(CANO, O); prato.scale.set(3.4, 0.12, 3.4); prato.position.y = 0.06; prato.castShadow = true; g.add(prato);
      b(A, [0, 0.72, 0], [1.8, 1.35, 2.3]); b(C, [0, 1.02, -0.25], [1.35, 0.95, 1.5]);
      for (const x1 of [-1, 1]) { b(A, [x1 * 0.72, 0.78, 0.75], [0.72, 0.72, 1.25], [0.35, x1 * 0.3, 0]); b(O, [x1 * 0.95, 0.6, 1.5], [0.2, 0.2, 0.8], [0.35, x1 * 0.3, 0]); b(O, [x1 * 1.05, 0.5, 1.85], [0.34, 0.26, 0.26]); b(C, [x1 * 0.95, 0.85, -0.35], [0.4, 0.5, 1.05], [0.5, 0, 0]); }
      g.position.set(x, 3, z); g.rotation.y = random() * 6; this.s.add(g); this.frangos.push({ g, y: 3, vy: 10, t: 0 });
    }
    limpar() { for (const a of this.aves.values()) this.s.remove(a.g); this.aves.clear(); for (const f of this.frangos) this.s.remove(f.g); this.frangos = []; this.aroT = 0; for (const b of [this.penas, this.milhos, this.papel]) for (const o of b.l) o.v = 0; }

    tamanho(w, h, vertical) { this.W = w; this.H = h; this.vertical = vertical; this.r.setSize(w, h, false); this.k.aspect = w / h; if (!vertical) this.k.setViewOffset(w, h, w * 0.115, 0, w, h); else this.k.setViewOffset(w, h, 0, h * 0.02, w, h); this.corte = true; }
    camera(dt) {
      const j = this.j, V = this.vertical, R = j.resultado, a = new T.Vector3(), o = new T.Vector3(); let fov, k = 2.2;
      if (V) { a.set(sin(this.t * 0.12) * 1.2, 21, 47); o.set(0, 4.6, 0); fov = 50; } else { a.set(sin(this.t * 0.12) * 1.5, 15.5, 39); o.set(0, 3.4, 0); fov = 40; }
      if (j.fase === 'entrada' && j.tf < 4.5) { if (V) { a.set(-26, 44, 150); o.set(26, 26, 0); } else { a.set(-30, 30, 120); o.set(24, 22, 0); } fov = V ? 62 : 46; k = 1.6; } // abertura: mostra onde estamos
      if (j.fase === 'revelacao' && R) {
        const seg = !R.pegou && j.tf > 8.2, q = seg || !R.alvo ? R.assassino : R.alvo, giro = q.yaw + 0.55 * sin(j.tf * 0.35) + 0.35, dist = V ? (j.tf < 4.2 && !seg ? lerp(13, 9, j.tf / 4.2) : 9.2) : lerp(11, 7.6, min(1, j.tf / 4.2));
        a.set(q.x - sin(giro) * dist, 3.3, q.z - cos(giro) * dist); o.set(q.x, V ? 1.7 : 1.9, q.z); fov = V ? 46 : 36; k = 3.4;
      }
      if (this.corte) { this.olho.copy(a); this.mira.copy(o); this.k.fov = fov; this.corte = false; }
      const e = 1 - Math.exp(-k * dt); this.olho.lerp(a, e); this.mira.lerp(o, e); this.k.fov = lerp(this.k.fov, fov, e); this.tremor = max(0, this.tremor - dt);
      this.k.position.copy(this.olho); this.k.position.y += sin(this.t * 70) * this.tremor * 0.5; this.k.lookAt(this.mira); this.k.updateProjectionMatrix(); this.k.updateMatrixWorld();
    }
    // na revelação, quem ficou na frente da câmera sai do quadro
    abrirCaminho() {
      const j = this.j, R = j.resultado, rev = j.fase === 'revelacao' && R, foco = rev && (!R.pegou && (j.tf > 8.2 || !R.alvo) ? R.assassino : R.alvo), f = foco && this.aves.get(foco);
      const w = new T.Vector3(), b = new T.Vector3(); if (f) { w.copy(f.g.position).sub(this.olho).setY(0); }
      for (const a of this.aves.values()) { let v = true; if (f && a !== f) { b.copy(a.g.position).sub(this.olho).setY(0); v = b.dot(w) / w.lengthSq() > 1.25 && a.g.position.distanceTo(f.g.position) > 3; } a.g.visible = v; }
      for (const q of this.frangos) q.g.visible = !f || q.g.position.distanceTo(f.g.position) > 4;
    }
    quadro(dt) {
      const j = this.j; this.t += dt; const lento = j.fase === 'revelacao' ? 0.4 : 1, d = dt * lento;
      for (const p of j.pombos) if (p.vivo && !this.aves.has(p)) { const a = new Pombo3D(p); this.aves.set(p, a); this.s.add(a.g); }
      const R = j.resultado;
      if (R && j.fase !== 'entrada') { // óculos e bigode, ou inocente depenado
        const x = R.alvo && this.aves.get(R.alvo), m = this.aves.get(R.assassino);
        if (j.fase === 'placar' || j.tf > 4.4) { if (R.pegou) { if (!m.mau) { m.disfarce(); this.confete(R.assassino.x, 2, R.assassino.z, 130); } } else if (x && !x.pelado) { this.soltaPenas(R.alvo, 90, 0.8); x.depenar(); } }
        if (!R.pegou && (j.fase === 'placar' || j.tf > 9.6)) m.disfarce();
      }
      for (const a of this.aves.values()) a.anima(d, this.t);
      if (j.chuva && j.chuva.resta > j.c.duraChuva - 2.6) { this.gotas = (this.gotas || 0) + dt * 46; const c = this.ouro ||= [cor('#ffc21f'), cor('#ffd75a'), cor('#f5a800')]; while (this.gotas > 1) { this.gotas--; const a = random() * 6.28, r = Math.sqrt(random()) * 4.2; this.solta(this.milhos, { x: j.chuva.x + cos(a) * r, y: 15 + random() * 5, z: j.chuva.z + sin(a) * r, vx: 0, vy: -9, vz: 0, v: 6 + random() * 3, s: 1.25, tipo: 'milho' }, c[Math.floor(random() * 3)]); } }
      for (const b of [this.penas, this.milhos, this.papel]) this.fisica(b, d);
      for (const f of this.frangos) { f.t += d; f.vy -= 40 * d; f.y += f.vy * d; if (f.y < 0) { f.y = 0; f.vy = f.vy < -5 ? -f.vy * 0.35 : 0; } f.g.position.y = f.y; f.g.scale.setScalar(trava((13 - f.t) * 1.5, 0, 1)); }
      this.frangos = this.frangos.filter((f) => f.t < 13.2 || (this.s.remove(f.g), false));
      this.aroT = max(0, this.aroT - dt); const v = min(1, this.aroT * 1.2); this.aro.material.opacity = v * (0.75 + 0.25 * sin(this.t * 14)); this.disco.material.opacity = v * 0.16; this.aro.visible = this.disco.visible = v > 0;
      this.moverPlateia(dt); this.camera(dt); this.abrirCaminho(); if (!this.cego) this.r.render(this.s, this.k);
    }
    fisica(b, dt) {
      const O = this.O;
      b.l.forEach((o, i) => {
        if (!o.x && o.x !== 0) return; o.v -= dt;
        if (o.y > 0.1 || o.vy > 0) { const ar = o.tipo === 'milho' ? 0 : 2.2; o.vy -= (o.tipo === 'milho' ? 24 : 9) * dt; o.vx -= o.vx * ar * dt; o.vz -= o.vz * ar * dt; if (ar) o.vy = max(o.vy, o.tipo === 'pena' ? -1.7 : -2.6); o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += dt * 3; o.rz += dt * 2.2; if (o.y <= 0.1) { if (o.tipo === 'milho' && o.vy < -7) { o.vy = 3 + random() * 2; o.vx = (random() - 0.5) * 3; o.vz = (random() - 0.5) * 3; } else { o.vy = 0; o.rx = o.rz = 0; } o.y = 0.1; } }
        O.position.set(o.x, o.y, o.z); O.rotation.set(o.rx, o.ry, o.rz); O.scale.setScalar(this.olho.distanceTo(O.position) < 6 ? 0 : o.s * trava(o.v, 0, 1)); /* nada tapando a câmera */ O.updateMatrix(); b.x.setMatrixAt(i, O.matrix); if (o.v <= 0) o.x = undefined;
      }); b.x.instanceMatrix.needsUpdate = true;
    }
    naTela(p, alt = 4) { const a = this.aves.get(p); if (!a) return null; const v = new T.Vector3(a.g.position.x, a.g.position.y + alt, a.g.position.z).project(this.k); return v.z > 1 ? null : { x: (v.x + 1) / 2 * this.W, y: (1 - v.y) / 2 * this.H, d: this.k.position.distanceTo(a.g.position) }; }
  }
  window.Palco = Palco;
})();
