// Agenda da Nave AURA: aplica o resultado das rodadas que já acabaram (fichas, Top 10)
// e planeja as próximas rodadas (semente + inscritos). O site só reproduz o que está aqui,
// então todo mundo vê a MESMA batalha. Uso: node robo/agenda.mjs <pasta-estado>
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { resultado, rng, ELEMENTOS, RESUMO, ESPERA } from "../src/sim.ts";

const PASTA = process.argv[2] || "estado";
const ler = (n, padrao) => { const p = join(PASTA, n); try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : padrao; } catch { return padrao; } };
const gravar = (n, d) => writeFileSync(join(PASTA, n), JSON.stringify(d, null, 1) + "\n");
const agora = Date.now();
const iso = (ms) => new Date(ms).toISOString();

const trip = ler("tripulacao.json", { tripulantes: [] }).tripulantes;
const agenda = ler("agenda.json", { rodadas: [] });
const fichas = ler("fichas.json", {});
let historico = ler("historico.json", []);
const bloqueados = new Set(existsSync(join(PASTA, "bloqueados.txt"))
  ? readFileSync(join(PASTA, "bloqueados.txt"), "utf8").split(/\r?\n/).map((s) => s.trim().toLowerCase().replace(/^@?/, "@")).filter((s) => s.length > 1) : []);

const ficha = (nome) => (fichas[nome] ??= { esmagou: 0, esmagado: 0, vitorias: 0, batalhas: 0 });
// XP: batalhas + usar o Instagram (cada dia com comentário +300, cada post diferente comentado +100). Igual em src/batalha.ts
// e curtidas no quarto (+20 cada; +100 a cada 10 no mesmo dia) e curtidas nos comentários do Instagram (+10 cada, até 50 por comentário)
const XP_DIA = 300, XP_POST = 100, XP_CURTIDA = 20, XP_BONUS = 100, XP_CURTIDA_IG = 10;
const nivel = (f) => 1 + Math.floor(Math.sqrt((f.esmagou * 10 + f.vitorias * 60 + f.batalhas * 3 + (f.dias ?? 0) * XP_DIA + (f.posts ?? 0) * XP_POST
  + (f.curtidas ?? 0) * XP_CURTIDA + (f.bonusCurtidas ?? 0) * XP_BONUS + (f.curtidasIg ?? 0) * XP_CURTIDA_IG) / 200));

// 0a) curtidas e visitas dos quartos (API na Hostinger); se falhar, fica o que já estava na ficha
try {
  const r = await fetch("https://saiunodf.com/naveaura/?todos=1", { signal: AbortSignal.timeout(10000), headers: { "User-Agent": "NaveAura-robo" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const todos = await r.json(), nomes = new Set(trip.map((t) => t.nome.toLowerCase()));
  for (const [n, x] of Object.entries(todos)) {
    if (!nomes.has(n) || bloqueados.has(n)) continue;
    const nome = trip.find((t) => t.nome.toLowerCase() === n).nome, f = ficha(nome);
    f.curtidas = x.c | 0; f.bonusCurtidas = x.b | 0; f.visitas = x.v | 0;
  }
} catch (e) { console.log("curtidas: sem resposta da API (" + e.message + ")"); }

// 0) comentários viram XP: soma só dia e post ainda não contados (guarda os recentes para não contar duas vezes)
for (const t of trip) {
  if (t.inicial || bloqueados.has(t.nome.toLowerCase()) || (!t.dias?.length && !t.posts?.length)) continue;
  const f = ficha(t.nome), vistos = (f.vistos ??= { d: [], p: [] });
  const novosD = (t.dias ?? []).filter((d) => !vistos.d.includes(d)), novosP = (t.posts ?? []).filter((p) => !vistos.p.includes(p));
  f.dias = (f.dias ?? 0) + novosD.length; f.posts = (f.posts ?? 0) + novosP.length;
  vistos.d = [...new Set([...vistos.d, ...novosD])].sort().slice(-20);
  vistos.p = [...new Set([...vistos.p, ...novosP])].slice(-80);
}

// 0b) curtidas dos comentários no Instagram: soma só o que cresceu em cada comentário (o comentário some da lista depois de 2 semanas, o XP fica)
for (const t of trip) {
  if (t.inicial || bloqueados.has(t.nome.toLowerCase()) || !t.ig) continue;
  const f = ficha(t.nome), vistos = (f.igVistos ??= {});
  for (const [id, n] of Object.entries(t.ig)) {
    const antes = vistos[id] ?? 0, agoraN = Math.min(50, n | 0);
    if (agoraN > antes) { f.curtidasIg = (f.curtidasIg ?? 0) + (agoraN - antes); vistos[id] = agoraN; }
  }
  const ids = Object.keys(vistos); if (ids.length > 300) for (const id of ids.slice(0, ids.length - 300)) delete vistos[id];
}

// 1) rodadas que já terminaram entram nas fichas e no histórico (só depois de passarem no site, para não estragar a surpresa)
for (const r of agenda.rodadas) {
  if (r.aplicada || r.inicio + r.duracao * 1000 > agora) continue;
  const res = r.resultado;
  for (const i of r.inscritos) if (i.nome && !bloqueados.has(i.nome.toLowerCase())) ficha(i.nome).batalhas++;
  for (const [n, e] of Object.entries(res.esmagadas)) if (!bloqueados.has(n.toLowerCase())) ficha(n).esmagou += e;
  for (const n of res.esmagados) if (!bloqueados.has(n.toLowerCase())) ficha(n).esmagado++;
  if (res.vencedor && !bloqueados.has(res.vencedor.toLowerCase())) ficha(res.vencedor).vitorias++;
  historico.push({ t: r.inicio + r.duracao * 1000, vencedor: res.vencedor, esmagadas: res.esmagadas });
  r.aplicada = true;
}
for (const b of bloqueados) delete fichas[b];
historico = historico.filter((h) => h.t > agora - 7 * 864e5).map((h) => ({ ...h, vencedor: bloqueados.has(String(h.vencedor).toLowerCase()) ? null : h.vencedor,
  esmagadas: Object.fromEntries(Object.entries(h.esmagadas).filter(([n]) => !bloqueados.has(n.toLowerCase()))) }));

// 2) planeja as próximas rodadas (até 40 min à frente)
agenda.rodadas = agenda.rodadas.filter((r) => r.inicio + (r.duracao + RESUMO + ESPERA) * 1000 > agora - 2 * 36e5);
// rodadas que começam daqui a mais de 12 min são refeitas (assim entra quem comentou agora);
// as mais próximas ficam como estão, porque o site pode já ter baixado a agenda
agenda.rodadas = agenda.rodadas.filter((r) => r.inicio <= agora + 12 * 60e3);
const tripulantes = trip.filter((t) => !bloqueados.has(t.nome.toLowerCase()));
const reais = tripulantes.filter((t) => !t.inicial), iniciais = tripulantes.filter((t) => t.inicial);
let ultima = agenda.rodadas[agenda.rodadas.length - 1];
let proxima = ultima ? ultima.inicio + (ultima.duracao + RESUMO + ESPERA) * 1000 : agora + 60e3;
if (proxima < agora + 30e3) proxima = agora + 90e3;   // o robô ficou parado: recomeça daqui a pouco
const embaralhar = (lista, r) => { const a = [...lista]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
while (proxima < agora + 40 * 60e3) {
  const seed = (Math.floor(proxima / 1000) * 2654435761) >>> 0, r = rng(seed ^ 0x9e3779b9);
  // até 30 por rodada: quem comentou vem primeiro; os seguidores iniciais completam; depois figurantes
  const escolhidos = [...embaralhar(reais, r), ...embaralhar(iniciais, r)].slice(0, 30);
  const inscritos = escolhidos.map((t) => {
    const f = ficha(t.nome);
    return { nome: t.nome, el: t.el ?? ELEMENTOS[Math.floor(r() * 3)], f: nivel(f) * 1e8 + f.vitorias * 1e4 + f.esmagou, h: t.humor ?? null };
  });
  while (inscritos.length < 30) inscritos.push({ nome: null, el: ELEMENTOS[Math.floor(r() * 3)], f: 0, h: null });
  const res = resultado(seed, inscritos, proxima);
  agenda.rodadas.push({ id: iso(proxima), seed, inicio: proxima, duracao: Math.round(res.duracao * 100) / 100, inscritos, resultado: res });
  proxima += (res.duracao + RESUMO + ESPERA) * 1000;
}
for (const n of Object.keys(fichas)) { const f = fichas[n]; if (!f.esmagou && !f.esmagado && !f.vitorias && !f.batalhas && !f.dias && !f.posts && !f.curtidas && !f.curtidasIg) delete fichas[n]; }

// 3) Top 10 das últimas 24 h (vitórias, depois esmagadas)
const soma = new Map();
for (const h of historico) {
  if (h.t < agora - 864e5) continue;
  for (const [n, e] of Object.entries(h.esmagadas)) { const x = soma.get(n) ?? { v: 0, e: 0 }; x.e += e; soma.set(n, x); }
  if (h.vencedor) { const x = soma.get(h.vencedor) ?? { v: 0, e: 0 }; x.v++; soma.set(h.vencedor, x); }
}
const top = [...soma].map(([nome, x]) => ({ nome, vitorias: x.v, esmagadas: x.e })).sort((a, b) => b.vitorias - a.vitorias || b.esmagadas - a.esmagadas).slice(0, 10);

agenda.atualizado = iso(agora);
gravar("agenda.json", agenda); gravar("fichas.json", fichas); gravar("historico.json", historico);
gravar("top10.json", { atualizado: iso(agora), lista: top });
console.log(`agenda: ${agenda.rodadas.length} rodadas (${agenda.rodadas.filter((r) => r.inicio > agora).length} futuras) · tripulantes ${tripulantes.length} (${reais.length} reais) · fichas ${Object.keys(fichas).length} · top ${top.length}`);
