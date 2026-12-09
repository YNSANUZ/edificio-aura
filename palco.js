/* Palco do Grito — cena 3D (arena no estilo do NO TOPO) com bonecos 2D.
   Tudo depende só do tempo t: window.renderAt(t) desenha o quadro e devolve um JPEG (para o gravador).
   Abrindo no navegador sem gravador, toca sozinho em loop. */
import * as THREE from "three";

const R = await (await fetch("roteiro_calc.json", { cache: "no-store" }).then((r) => r.ok ? r : fetch("roteiro.json", { cache: "no-store" }))).json();
const W = 1080, H = 1920;
const T = R.tempos, N = R.vencedores.length;
const T_SHOW = T.intro + T.fila;
const SAIDA = T.vez - T.andar - T.grito;                 // tempo para sair do palco
const G = R.vencedores.map((v) => v.grito || T.grito);   // cada grito dura conforme o tamanho da frase/voz
const INI = []; { let a = T_SHOW; for (const g of G) { INI.push(a); a += T.andar + g + SAIDA; } }
const FIM_SHOW = INI[N - 1] + T.andar + G[N - 1] + SAIDA;
const TOTAL = FIM_SHOW + T.final;
const iDe = (t) => { for (let i = N - 1; i >= 0; i--) if (t >= INI[i]) return i; return 0; };
window.TOTAL = TOTAL;

const LIME = "#b9ff38", NAVY = 0x19305f, ESCURO = "#060a16";
const FONTE = `"Baloo 2", "Segoe UI", Arial, sans-serif`;

/* ---------- utilidades ---------- */
function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => (k = clamp(k), k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const easeOut = (k) => 1 - Math.pow(1 - clamp(k), 3);
const back = (k) => { k = clamp(k); const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const V = (a, b, k) => a.clone().lerp(b, k);
function texCanvas(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const bonecoDe = (u) => 1 + (hashStr(u) % 20);   // o mesmo @ sempre gera o mesmo boneco

/* ---------- plateia: nomes inventados (fila 6º em diante) ---------- */
const r0 = rng(7);
const NOMES = ["lu", "caio", "mari", "gabi", "leo", "juh", "pedro", "lari", "vini", "manu", "theo", "isa", "davi", "bel", "gui", "carol", "joao", "luna", "enzo", "clara", "biel", "malu", "nando", "sofi", "kaka", "rick", "tati", "dani", "vivi", "zeca", "lele", "fe", "nick", "bruna", "kiko", "maya"];
const SUF = ["_", ".", "__", "_oficial", ".br", "_07", "123", ".x", "zinha", "_real", ".lima", "_s2"];
const plateia = (R.plateia || NOMES.map((n) => n + SUF[Math.floor(r0() * SUF.length)] + (r0() < .4 ? Math.floor(r0() * 90 + 10) : "")))
  .map((u, i) => ({ u, pos: N + 1 + i }));
const LUGARES = 36;   // a arquibancada sempre tem gente: quem falta vira figurante sem nome

/* ---------- renderizador + cena ---------- */
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
gl.setPixelRatio(1); gl.setSize(W, H, false);
gl.outputColorSpace = THREE.SRGBColorSpace;
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
const out = document.getElementById("out"); out.width = W; out.height = H;
const ctx = out.getContext("2d");

const cena = new THREE.Scene();
{
  const c = document.createElement("canvas"); c.width = 8; c.height = 512; const g = c.getContext("2d");
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, "#02040b"); gr.addColorStop(.6, "#0b1330"); gr.addColorStop(1, "#1a2a5c");
  g.fillStyle = gr; g.fillRect(0, 0, 8, 512); cena.background = texCanvas(c);
}
cena.fog = new THREE.Fog(0x0b1330, 38, 95);
const cam = new THREE.PerspectiveCamera(52, W / H, .1, 300);

cena.add(new THREE.HemisphereLight(0x9fb4ff, 0x0a0f20, 1.5));
const spot = new THREE.SpotLight(0xffffff, 380, 40, .42, .55, 1.2); spot.position.set(0, 15, 7); spot.target.position.set(0, 0, 0); cena.add(spot, spot.target);
const spotLime = new THREE.SpotLight(0xb9ff38, 160, 45, .6, .7, 1.2); spotLime.position.set(0, 12, -9); spotLime.target.position.set(0, 0, 1); cena.add(spotLime, spotLime.target);
const fillLuz = new THREE.PointLight(0x6f8cff, 60, 40); fillLuz.position.set(0, 6, 10); cena.add(fillLuz);

/* chão com grade */
const chao = new THREE.Mesh(new THREE.CircleGeometry(80, 64), new THREE.MeshStandardMaterial({ color: 0x0a1026, roughness: .9 }));
chao.rotation.x = -Math.PI / 2; cena.add(chao);
const grade = new THREE.GridHelper(120, 60, 0x24407a, 0x14224a); grade.position.y = .01; cena.add(grade);

/* palco */
const matNavy = new THREE.MeshStandardMaterial({ color: NAVY, roughness: .55, metalness: .1 });
const palco = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, .6, 64), matNavy); palco.position.y = .3; cena.add(palco);
const aro = new THREE.Mesh(new THREE.TorusGeometry(4.22, .07, 8, 96), new THREE.MeshBasicMaterial({ color: LIME }));
aro.rotation.x = Math.PI / 2; aro.position.y = .61; cena.add(aro);
const degrau = new THREE.Mesh(new THREE.BoxGeometry(2.4, .3, 1), matNavy); degrau.position.set(0, .15, 4.6); cena.add(degrau);
/* microfone */
const ferro = new THREE.MeshStandardMaterial({ color: 0x222833, metalness: .7, roughness: .3 });
const pe = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.55, 10), ferro); pe.position.set(.75, .6 + .78, 1.35); cena.add(pe);
const base = new THREE.Mesh(new THREE.CylinderGeometry(.28, .3, .05, 20), ferro); base.position.set(.75, .63, 1.35); cena.add(base);
const mic = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 12), new THREE.MeshStandardMaterial({ color: 0x9aa3b5, metalness: .8, roughness: .35 })); mic.position.set(.62, 2.2, 1.35); cena.add(mic);

/* arquibancada em anel (com vão atrás para o telão e na frente para a entrada) */
const ANDARES = 4, matAz = new THREE.MeshStandardMaterial({ color: 0x1b3478, roughness: .7 }), matAz2 = new THREE.MeshStandardMaterial({ color: 0x2a4da8, roughness: .6 });
const assentos = [];
for (let k = 0; k < ANDARES; k++) {
  const r = 9.5 + k * 2.1, h = .5 + k * .85;
  for (let lado of [-1, 1]) {
    for (let a = .42; a < Math.PI - .62; a += .085) {
      const th = a * lado, x = Math.sin(th) * r, z = Math.cos(th) * r;
      const bloco = new THREE.Mesh(new THREE.BoxGeometry(r * .086, h, 2.05), matAz); bloco.position.set(x, h / 2, z); bloco.rotation.y = th; cena.add(bloco);
      const enc = new THREE.Mesh(new THREE.BoxGeometry(r * .07, .55, .18), matAz2);
      enc.position.set(Math.sin(th) * (r + .75), h + .27, Math.cos(th) * (r + .75)); enc.rotation.y = th; cena.add(enc);
      assentos.push({ k, th, x: Math.sin(th) * (r + .1), y: h, z: Math.cos(th) * (r + .1) });
    }
  }
  const borda = new THREE.Mesh(new THREE.TorusGeometry(r - 1.02, .03, 6, 160, Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0x3e64c8 }));
  borda.rotation.x = Math.PI / 2; borda.position.y = h + .01; cena.add(borda);
}
/* luzinhas do perímetro */
const luzes = [];
for (let a = 0; a < Math.PI * 2; a += .07) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({ color: LIME }));
  m.position.set(Math.sin(a) * 8.1, .12, Math.cos(a) * 8.1); cena.add(m); luzes.push({ m, a });
}

/* telão */
const telaoC = document.createElement("canvas"); telaoC.width = 1280; telaoC.height = 720;
const telaoT = texCanvas(telaoC);
const costas = [];   // peças que só aparecem quando a câmera está na frente delas (as costas são pretas e tapam a vista)
{
  const g = new THREE.Group(); cena.add(g);
  const moldura = new THREE.Mesh(new THREE.BoxGeometry(13.4, 7.9, .5), new THREE.MeshStandardMaterial({ color: 0x05070d, roughness: .4 }));
  moldura.position.set(0, 6.2, -12); g.add(moldura);
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 7.1), new THREE.MeshBasicMaterial({ map: telaoT, toneMapped: false }));
  tela.position.set(0, 6.2, -11.73); g.add(tela);
  for (const x of [-5, 5]) { const poste = new THREE.Mesh(new THREE.BoxGeometry(.5, 2.4, .5), ferro); poste.position.set(x, 1.2, -12); g.add(poste); }
  costas.push({ g, p: v3(0, 6.2, -12), n: v3(0, 0, 1) });
}
/* placas laterais: PRÓXIMOS (esq.) e TEMA (dir.) */
function placa(x, z, rotY) {
  const c = document.createElement("canvas"); c.width = 600; c.height = 1000; const t = texCanvas(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 5.5), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  const g = new THREE.Group(); cena.add(g);
  m.position.set(x, 4.4, z); m.rotation.y = rotY; g.add(m);
  const fundo = new THREE.Mesh(new THREE.BoxGeometry(3.6, 5.8, .2), new THREE.MeshStandardMaterial({ color: 0x05070d }));
  fundo.position.copy(m.position); fundo.rotation.y = rotY; fundo.translateZ(-.12); g.add(fundo);
  costas.push({ g, p: v3(x, 4.4, z), n: v3(Math.sin(rotY), 0, Math.cos(rotY)) });
  return { c, t };
}
const placaFila = placa(-8.3, -8.4, .78), placaTema = placa(8.3, -8.4, -.78);

/* outdoor que acompanha a câmera, sempre no fundo da arquibancada, com os gritos deste Reel */
const outC = document.createElement("canvas"); outC.width = 1600; outC.height = 900;
const outT = texCanvas(outC);
const outdoor = new THREE.Group(); outdoor.scale.setScalar(.78); cena.add(outdoor);
{
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(13, 7.3), new THREE.MeshBasicMaterial({ map: outT, toneMapped: false })); tela.position.z = .16; outdoor.add(tela);
  const moldura = new THREE.Mesh(new THREE.BoxGeometry(13.6, 7.9, .3), new THREE.MeshStandardMaterial({ color: 0x05070d })); outdoor.add(moldura);
  for (const x of [-4.5, 4.5]) { const pe = new THREE.Mesh(new THREE.BoxGeometry(.4, 6, .4), ferro); pe.position.set(x, -4.5, 0); outdoor.add(pe); }
}
let chaveOutdoor = "";
function desenharOutdoor(i) {
  const k = "o" + i; if (k === chaveOutdoor) return; chaveOutdoor = k;
  const g = outC.getContext("2d"), w = 1600, h = 900;
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#14275a"); gr.addColorStop(1, "#060b19");
  g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = LIME; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = LIME; g.font = `800 96px ${FONTE}`; g.fillText("NO PALCO HOJE 🎤", w / 2, 110);
  const lista = R.vencedores.slice(0, 5), alt = Math.min(140, 660 / Math.max(lista.length, 1));
  lista.forEach((v, j) => {
    const y = 230 + j * alt + alt / 2 - 40, agora = j === i;
    if (agora) { g.fillStyle = LIME; g.beginPath(); g.roundRect(120, y - alt * .42, w - 240, alt * .84, 40); g.fill(); }
    g.fillStyle = agora ? "#06101f" : (j < i ? "rgba(255,255,255,.45)" : "#fff");
    g.font = `800 ${Math.round(alt * .55)}px ${FONTE}`; g.fillText(`${j + 1}º  @${v.u}`, w / 2, y + 4, w - 300);
  });
  outT.needsUpdate = true;
}

/* fachos de luz (cones transparentes) */
const fachos = [];
for (const [x, cor] of [[-6, 0xb9ff38], [6, 0xffffff], [0, 0x7fa0ff]]) {
  const g = new THREE.ConeGeometry(2.4, 16, 32, 1, true); g.translate(0, -8, 0);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(x, 16, -4); cena.add(m); fachos.push(m);
}

/* ---------- bonecos 2D ---------- */
const loader = new THREE.TextureLoader();
const texs = {};
async function tex(n) { if (!texs[n]) { const t = await loader.loadAsync(`img/corpo${n}.png`); t.colorSpace = THREE.SRGBColorSpace; texs[n] = t; } return texs[n]; }

function etiqueta(texto, pos, { tam = 64, destaque = false } = {}) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  const f = `800 ${tam}px ${FONTE}`; g.font = f;
  const wNome = g.measureText(texto).width, wPos = g.measureText(pos).width;
  const pad = tam * .5, h = tam * 1.55, w = Math.ceil(wNome + wPos + pad * 3.2);
  c.width = w; c.height = Math.ceil(h);
  g.font = f;
  g.fillStyle = destaque ? LIME : "rgba(4,8,20,.92)"; g.beginPath(); g.roundRect(0, 0, w, h, h / 2); g.fill();
  if (!destaque) { g.strokeStyle = "rgba(185,255,56,.85)"; g.lineWidth = 5; g.stroke(); }
  g.textBaseline = "middle";
  g.fillStyle = destaque ? "#06101f" : "#fff"; g.fillText(texto, pad, h / 2 + 3);
  // posição na fila em "pílula" verde
  const px = pad * 1.9 + wNome, pw = wPos + pad * .9;
  g.fillStyle = destaque ? "#06101f" : LIME; g.beginPath(); g.roundRect(px - pad * .25, h * .14, pw, h * .72, h * .36); g.fill();
  g.fillStyle = destaque ? LIME : "#06101f"; g.fillText(pos, px + pad * .2, h / 2 + 3);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texCanvas(c), transparent: true, depthTest: false, toneMapped: false }));
  const alt = destaque ? .34 : .5; s.scale.set(alt * w / h, alt, 1); s.renderOrder = 20; s.center.set(.5, 0);
  return s;
}

async function boneco(u, pos, alt = 1.75, destaque = false) {
  const t = await tex(bonecoDe(u));
  const g = new THREE.Group();
  const corpo = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, alphaTest: .25 }));
  corpo.center.set(.5, 0); const ar = t.image.width / t.image.height; corpo.scale.set(alt * ar, alt, 1); g.add(corpo);
  let tag = null;
  if (pos != null) { tag = etiqueta("@" + u, pos + "º", { destaque }); tag.position.y = alt + .12; g.add(tag); }
  cena.add(g);
  return { g, corpo, tag, alt, ar, fase: (hashStr(u) % 1000) / 1000 * 6.28 };
}

/* ---------- desenho do telão e placas ---------- */
function quebrar(g, txt, larg) {
  const pal = txt.split(" "), linhas = []; let l = "";
  for (const p of pal) { const t2 = l ? l + " " + p : p; if (g.measureText(t2).width > larg && l) { linhas.push(l); l = p; } else l = t2; }
  if (l) linhas.push(l); return linhas;
}
let chaveTelao = "", chavePlacas = "";
function desenharTelao(i) {
  const k = "t" + i; if (k === chaveTelao) return; chaveTelao = k;
  const g = telaoC.getContext("2d"), w = 1280, h = 720;
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#14275a"); gr.addColorStop(1, "#060b19");
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(185,255,56,.5)"; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28);
  g.textAlign = "center"; g.textBaseline = "middle";
  if (i < 0) {
    g.fillStyle = LIME; g.font = `800 150px ${FONTE}`; g.fillText("PALCO", w / 2, 250);
    g.fillStyle = "#fff"; g.font = `800 120px ${FONTE}`; g.fillText("DO GRITO", w / 2, 390);
    g.fillStyle = "rgba(255,255,255,.7)"; g.font = `700 46px ${FONTE}`; g.fillText("comente • suba na fila • grite", w / 2, 540);
  } else {
    const v = R.vencedores[i];
    // durante o show o telão mostra a mesma lista do outdoor (os 5 deste Reel, com quem está gritando em destaque)
    desenharOutdoor(i); g.drawImage(outC, 0, 0, w, h);
  }
  telaoT.needsUpdate = true;
}
function desenharPlacas(i) {
  const k = "p" + i; if (k === chavePlacas) return; chavePlacas = k;
  { // fila
    const g = placaFila.c.getContext("2d");
    const gr = g.createLinearGradient(0, 0, 0, 1000); gr.addColorStop(0, "#182d62"); gr.addColorStop(1, "#080c19");
    g.fillStyle = gr; g.fillRect(0, 0, 600, 1000); g.strokeStyle = LIME; g.lineWidth = 12; g.strokeRect(10, 10, 580, 980);
    g.textAlign = "center"; g.fillStyle = LIME; g.font = `800 76px ${FONTE}`; g.fillText("A FILA", 300, 120);
    const lista = [...R.vencedores.map((v, j) => ({ u: v.u, pos: j + 1 })), ...plateia].filter((p) => p.pos > i + 1).slice(0, 6);
    g.textAlign = "left";
    lista.forEach((p, j) => {
      g.fillStyle = j === 0 ? LIME : "rgba(255,255,255,.55)"; g.font = `800 56px ${FONTE}`; g.fillText(p.pos + "º", 44, 250 + j * 122);
      g.fillStyle = "#fff"; g.font = `700 42px ${FONTE}`; g.fillText("@" + p.u, 150, 250 + j * 122, 420);
    });
    placaFila.t.needsUpdate = true;
  }
  { // tema
    const g = placaTema.c.getContext("2d");
    const gr = g.createLinearGradient(0, 0, 0, 1000); gr.addColorStop(0, "#3a1d63"); gr.addColorStop(1, "#0c0819");
    g.fillStyle = gr; g.fillRect(0, 0, 600, 1000); g.strokeStyle = "#ff5fa2"; g.lineWidth = 12; g.strokeRect(10, 10, 580, 980);
    g.textAlign = "center"; g.fillStyle = "#ff5fa2"; g.font = `800 76px ${FONTE}`; g.fillText("TEMA", 300, 120);
    g.fillStyle = "#fff"; g.font = `800 62px ${FONTE}`;
    quebrar(g, R.tema.toUpperCase(), 500).forEach((l, j) => g.fillText(l, 300, 300 + j * 80));
    g.fillStyle = "rgba(255,255,255,.6)"; g.font = `700 40px ${FONTE}`; g.fillText("comente o seu 👇", 300, 880);
    placaTema.t.needsUpdate = true;
  }
}

/* ---------- montar a plateia e os vencedores ---------- */
await document.fonts.load(`800 60px "Baloo 2"`); await document.fonts.load(`600 60px "Baloo 2"`);
const r1 = rng(21);
// espalha a plateia pelos dois lados e pelos 3 primeiros andares
const escolhidos = [];
for (let k = 0; k < 3; k++) {
  const doAndar = assentos.filter((s) => s.k === k).sort((a, b) => a.th - b.th);
  const quantos = Math.ceil(Math.max(LUGARES, plateia.length) / 3), passo = doAndar.length / quantos;
  for (let j = 0; j < quantos; j++) escolhidos.push(doAndar[Math.floor(j * passo + (k * .33 * passo))]);
}
escolhidos.sort(() => r1() - .5);
const publico = [];
for (let j = 0; j < Math.max(LUGARES, plateia.length); j++) {
  const p = plateia[j] || { u: "figurante" + j, pos: null }, s = escolhidos[j % escolhidos.length];
  const b = await boneco(p.u, p.pos, 1.55);
  b.g.position.set(s.x, s.y, s.z); b.base = s.y; b.sorteio = r1();
  publico.push(b);
}
const vencedores = [];
for (let i = 0; i < N; i++) { const v = R.vencedores[i]; const b = await boneco(v.u, i + 1, 4.2, true); b.g.visible = false; vencedores.push(b); }
desenharTelao(-1); desenharPlacas(-1);

/* ---------- câmera por tempo ---------- */
function orbita(t, perto) {
  const a = .55 - (t - T_SHOW) * .16, d = lerp(19.5, 17.5, perto);
  return { pos: v3(Math.sin(a) * d, lerp(12, 11, perto), Math.cos(a) * d), alvo: v3(0, lerp(1.6, 4.6, perto), 0) };
}
function camera(t) {
  let pos, alvo, tremor = 0;
  if (t < T.intro) {
    const k = ease(t / T.intro), a = lerp(.9, 0, k);
    pos = v3(Math.sin(a) * lerp(36, 15, k), lerp(26, 5.5, k), Math.cos(a) * lerp(36, 15, k)); alvo = V(v3(0, 3, -4), v3(0, 2.2, 0), k);
  } else if (t < T_SHOW) {
    const k = ease((t - T.intro) / T.fila), a = lerp(1.95, .75, k);
    pos = v3(Math.sin(a) * 1.5, 3.8, Math.cos(a) * 1.5); alvo = v3(Math.sin(a + .1) * 12, 2.3, Math.cos(a + .1) * 12);
  } else if (t < FIM_SHOW) {
    // câmera aberta girando devagar em volta da arena; chega um pouco mais perto durante cada grito
    const i = iDe(t), tau = t - INI[i];
    const perto = tau > T.andar ? Math.sin(Math.PI * clamp((tau - T.andar) / (G[i] + SAIDA))) : 0;
    ({ pos, alvo } = orbita(t, perto));
    const s = tau - T.andar; if (s > 0 && s < G[i]) tremor = .22 * Math.exp(-s * 2.5);
    const kIn = ease((t - T_SHOW) / 1.2);    // sai da câmera da plateia para a órbita
    if (kIn < 1) { const a = .75, kA = ease(clamp((t - T_SHOW) / .5)); pos = V(v3(Math.sin(a) * 1.5, 3.8, Math.cos(a) * 1.5), pos, kIn); alvo = V(v3(Math.sin(a + .1) * 12, 2.3, Math.cos(a + .1) * 12), alvo, kA); }
  } else {
    const k = ease((t - FIM_SHOW) / T.final), o = orbita(FIM_SHOW, 0);
    pos = V(o.pos, v3(0, 15, 21), k); alvo = V(o.alvo, v3(0, 1.5, -3), k);
  }
  if (tremor) { pos.x += Math.sin(t * 71) * tremor; pos.y += Math.sin(t * 53 + 1) * tremor; alvo.x += Math.sin(t * 61 + 2) * tremor * .6; }
  cam.position.copy(pos); cam.lookAt(alvo);
}

/* ---------- camada 2D (textos do Reel) ---------- */
function pilula(txt, x, y, { tam = 46, fundo = "rgba(4,8,20,.85)", cor = "#fff", borda = LIME, alinh = "left" } = {}) {
  ctx.font = `800 ${tam}px ${FONTE}`; const w = ctx.measureText(txt).width + tam * 1.1, h = tam * 1.6;
  const x0 = alinh === "center" ? x - w / 2 : alinh === "right" ? x - w : x;
  ctx.fillStyle = fundo; ctx.beginPath(); ctx.roundRect(x0, y, w, h, h / 2); ctx.fill();
  if (borda) { ctx.strokeStyle = borda; ctx.lineWidth = 4; ctx.stroke(); }
  ctx.fillStyle = cor; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillText(txt, x0 + tam * .55, y + h / 2 + 3);
  return w;
}
function textoGrande(linhas, y, { tam = 96, cor = "#fff", contorno = "#06101f", esp = 1.12 } = {}) {
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  linhas.forEach((l, j) => {
    const c = typeof l === "string" ? cor : l[1], s = typeof l === "string" ? l : l[0];
    ctx.font = `800 ${tam}px ${FONTE}`; ctx.lineWidth = tam * .22; ctx.strokeStyle = contorno; ctx.strokeText(s, W / 2, y + j * tam * esp);
    ctx.fillStyle = c; ctx.fillText(s, W / 2, y + j * tam * esp);
  });
}
function balaoGrito(v, i, s) {
  const pop = back(s / .28), sai = 1 - clamp((s - G[i] + .15) / .15);
  const esc = pop * sai; if (esc <= 0) return;
  const tre = s < .9 ? Math.sin(s * 80) * 6 * (1 - s / .9) : 0;
  ctx.save(); ctx.translate(W / 2 + tre, 470); ctx.rotate((i % 2 ? 1 : -1) * .03); ctx.scale(esc, esc);
  ctx.font = `800 88px ${FONTE}`; const ls = quebrar(ctx, v.texto, 840);
  const lh = 110, hB = ls.length * lh + 90, wB = 920;
  // balão preto translúcido (dá para ver a plateia e os nomes atrás), sem borda pesada
  const bal = new Path2D(); bal.roundRect(-wB / 2, -hB / 2, wB, hB, 56);
  bal.moveTo(-36, hB / 2); bal.lineTo(10, hB / 2 + 90); bal.lineTo(56, hB / 2);
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fill(bal);
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 4; ctx.stroke(bal);
  // letra branca e grossa, com contorno escuro fino para ler sobre qualquer fundo
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
  ctx.font = `800 88px ${FONTE}`;
  ls.forEach((l, j) => {
    const y = -((ls.length - 1) * lh) / 2 + j * lh + 4;
    ctx.lineWidth = 8; ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.strokeText(l, 0, y);
    ctx.fillStyle = "#fff"; ctx.fillText(l, 0, y);
  });
  ctx.restore();
}
const EMOJIS = ["😂", "😱", "🔥", "🤣", "👏", "😳", "💀", "❤️"];
function emojis(t0, t, sem) {
  const s = t - t0; if (s < 0 || s > 1.8) return; const r = rng(sem);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (let j = 0; j < 14; j++) {
    const atraso = r() * .6, x = 120 + r() * (W - 240), vel = 700 + r() * 500, tam = 70 + r() * 60, e = EMOJIS[Math.floor(r() * EMOJIS.length)];
    const ss = s - atraso; if (ss < 0) continue;
    const y = H - 440 - ss * vel, a = clamp(1.6 - ss * 1.2) * clamp((y - 900) / 250);
    ctx.globalAlpha = a; ctx.font = `${tam}px "Segoe UI Emoji", sans-serif`; ctx.fillText(e, x + Math.sin(ss * 6 + j) * 30, y); ctx.globalAlpha = 1;
  }
}

function overlay(t) {
  // faixa escura em cima e embaixo para os textos lerem bem
  let gr = ctx.createLinearGradient(0, 0, 0, 380); gr.addColorStop(0, "rgba(2,4,10,.75)"); gr.addColorStop(1, "rgba(2,4,10,0)");
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, 380);
  gr = ctx.createLinearGradient(0, H - 560, 0, H); gr.addColorStop(0, "rgba(2,4,10,0)"); gr.addColorStop(1, "rgba(2,4,10,.85)");
  ctx.fillStyle = gr; ctx.fillRect(0, H - 560, W, 560);

  pilula("🎤 PALCO DO GRITO", 48, 70, { tam: 44, fundo: LIME, cor: "#06101f", borda: null });
  pilula("🔴 AO VIVO", W - 48, 70, { tam: 40, alinh: "right", borda: null });

  if (t < T.intro) {
    const k = easeOut((t - .2) / .5);
    ctx.globalAlpha = clamp(k); textoGrande(N === 1 ? ["1 PESSOA", ["GRITOU", LIME], "ONTEM 😳"] : [`${N} PESSOAS`, ["GRITARAM", LIME], "ONTEM 😳"], 700 + (1 - k) * 60, { tam: 130 }); ctx.globalAlpha = 1;
    ctx.globalAlpha = clamp((t - 1) / .4);
    ctx.font = `700 50px ${FONTE}`; pilula("TEMA: " + R.tema, W / 2, H - 330, { tam: 44, alinh: "center" }); ctx.globalAlpha = 1;
  } else if (t < T_SHOW) {
    const k = easeOut((t - T.intro) / .4);
    ctx.globalAlpha = k;
    textoGrande(["COMENTOU?", ["VOCÊ JÁ ESTÁ", LIME], ["NA PLATEIA 👀", LIME]], 330, { tam: 92 });
    pilula("o número na cabeça = sua vez na fila", W / 2, H - 330, { tam: 46, alinh: "center" });
    ctx.globalAlpha = 1;
  } else if (t < FIM_SHOW) {
    const i = iDe(t), tau = t - INI[i], v = R.vencedores[i];
    pilula(`${i + 1}/${N}`, 48, 190, { tam: 40 });
    if (tau < T.andar + .1) { // nome entrando
      const k = easeOut(tau / .35);
      ctx.globalAlpha = k; textoGrande([[`${i + 1}º LUGAR`, LIME]], 470, { tam: 90 }); ctx.globalAlpha = 1;
    }
    const s = tau - T.andar;
    if (s >= 0 && s < G[i]) {
      if (s < .12) { ctx.fillStyle = `rgba(255,255,255,${.55 * (1 - s / .12)})`; ctx.fillRect(0, 0, W, H); }
      balaoGrito(v, i, s);
    }
    const kNome = easeOut(tau / .4);
    ctx.globalAlpha = kNome;
    pilula(`@${v.u}`, W / 2, H - 330, { tam: 66, alinh: "center", fundo: "rgba(4,8,20,.9)" });
    ctx.globalAlpha = 1;
    emojis(INI[i] + T.andar + G[i] * .7, t, 100 + i);
  } else {
    const s = t - FIM_SHOW, k = back(s / .45);
    ctx.fillStyle = `rgba(2,4,10,${.5 * clamp(s / .3)})`; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, 760); ctx.scale(k, k); ctx.translate(-W / 2, -760);
    textoGrande(["COMENTA", ["O TEU GRITO 👇", LIME]], 700, { tam: 120 });
    ctx.restore();
    ctx.globalAlpha = clamp((s - .5) / .4);
    textoGrande(["os 5 mais curtidos", "sobem no palco"], 1080, { tam: 62, esp: 1.2 });
    pilula("PRÓXIMO TEMA: " + R.proximo_tema, W / 2, H - 340, { tam: 42, alinh: "center", fundo: LIME, cor: "#06101f", borda: null });
    ctx.globalAlpha = 1;
  }
}

/* ---------- quadro ---------- */
const P_ENT = v3(0, 0, 11), P_DEG = v3(0, .3, 5.0), P_MIC = v3(0, .6, 1.05);
function quadro(t) {
  t = clamp(t, 0, TOTAL - 1e-3);
  const emShow = t >= T_SHOW && t < FIM_SHOW;
  const iAtual = emShow ? iDe(t) : -1;
  desenharOutdoor(iAtual); desenharTelao(iAtual); desenharPlacas(iAtual);

  // reação da plateia (pula mais quando alguém grita)
  let reacao = .15;
  if (emShow) { const s = t - INI[iAtual] - T.andar; if (s > .1) reacao = s < G[iAtual] + .5 ? 1 : .4; }
  if (t >= FIM_SHOW) reacao = .8;
  for (const b of publico) {
    const pulo = Math.max(0, Math.sin(t * (7 + b.sorteio * 4) + b.fase)) * .32 * reacao * (b.sorteio > .25 ? 1 : .3);
    b.g.position.y = b.base + pulo;
    b.corpo.scale.set(b.alt * b.ar * (1 + pulo * .15), b.alt * (1 - pulo * .08), 1);
  }

  // vencedores
  vencedores.forEach((b, i) => {
    const tau = t - INI[i];
    if (!emShow || i !== iAtual) { b.g.visible = false; return; }
    b.g.visible = true;
    let p, sx = 1, sy = 1;
    if (tau < T.andar) {
      const k = tau / T.andar;
      p = k < .55 ? V(P_ENT, P_DEG, ease(k / .55)) : V(P_DEG, P_MIC, ease((k - .55) / .45));
      p.y += Math.abs(Math.sin(tau * 15)) * .16;
    } else if (tau < T.andar + G[i]) {
      const s = tau - T.andar; p = P_MIC.clone();
      if (s < .14) { sx = 1.14; sy = .84; } else { sx = .94 + Math.sin(s * 40) * .02; sy = 1.1 + Math.sin(s * 33) * .03; p.x += Math.sin(s * 95) * .03; }
    } else {
      const k = (tau - T.andar - G[i]) / SAIDA, lado = i % 2 ? -1 : 1;
      p = V(P_MIC, v3(5.5 * lado, 0, 2.5), ease(k)); p.y += Math.sin(clamp(k) * Math.PI) * 1.6;
    }
    b.g.position.copy(p);
    b.corpo.scale.set(b.alt * b.ar * sx, b.alt * sy, 1);
    b.tag.position.y = b.alt * sy + .12;
    b.tag.visible = tau < T.andar;   // durante o grito o nome aparece embaixo, na pílula
  });

  // luzes
  luzes.forEach(({ m, a }, j) => { m.visible = Math.sin(t * 5 - a * 4 + (j % 3)) > -.3; });
  fachos.forEach((f, j) => { f.rotation.z = Math.sin(t * .9 + j * 2.1) * .35; f.rotation.x = Math.cos(t * .7 + j) * .2; });
  spot.intensity = emShow ? 520 : 380;

  camera(t);
  // outdoor do lado oposto à câmera, atrás da arquibancada, virado para ela
  { const a = Math.atan2(cam.position.x, cam.position.z) + Math.PI;
    outdoor.position.set(Math.sin(a) * 17.6, 3.9, Math.cos(a) * 17.6); outdoor.lookAt(cam.position.x * .2, 3.9, cam.position.z * .2); }
  for (const c of costas) c.g.visible = cam.position.clone().sub(c.p).dot(c.n) > 1;
  // nomes da plateia muito perto da câmera ficam enormes e tapam a tela: somem suavemente
  const limiar = t < T_SHOW ? 0 : 17;   // na cena da plateia todos aparecem; com a câmera aberta só os de longe
  for (const b of publico) if (b.tag) b.tag.material.opacity = clamp((b.g.position.distanceTo(cam.position) - limiar) / 3);
  gl.render(cena, cam);
  ctx.drawImage(gl.domElement, 0, 0, W, H);
  overlay(t);
}

window.renderAt = (t, q = .9) => { quadro(t); return out.toDataURL("image/jpeg", q).slice(23); };
window.pronto = true;

if (!new URLSearchParams(location.search).has("gravar")) {
  const t0 = performance.now();
  const loop = () => { quadro(((performance.now() - t0) / 1000) % TOTAL); requestAnimationFrame(loop); };
  loop();
}
