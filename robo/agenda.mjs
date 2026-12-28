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

const ficha = (nome) => (fichas[nome] ??= { esmagou: 0, esmagado: 0, vitorias: 0, batalhas: 0, xpBat: 0 });
// XP: batalhas + usar o Instagram (cada dia com comentário +300, cada post diferente comentado +100). Igual em src/batalha.ts
// e curtidas no quarto (+20 cada; +100 a cada 10 no mesmo dia) e curtidas nos comentários do Instagram (+10 cada, até 50 por comentário)
// Desde 12/12 (noite): dia com comentário vale 500; dias seguidos dão bônus (+100 por dia de sequência, até +500);
// batalhas dão no máximo TETO_BAT XP por dia (xpBat guarda o XP de batalha; quem já tinha ficha começou com o que já tinha ganho).
const XP_DIA = 500, XP_POST = 100, XP_CURTIDA = 20, XP_BONUS = 100, XP_CURTIDA_IG = 10, XP_SEQ = 100, SEQ_MAX = 5, TETO_BAT = 600;
const xpBatContado = (f) => f.esmagou * 10 + f.vitorias * 60 + f.batalhas * 3;
const nivel = (f) => 1 + Math.floor(Math.sqrt(((f.xpBat ?? xpBatContado(f)) + (f.dias ?? 0) * XP_DIA + (f.posts ?? 0) * XP_POST + (f.bonusSeq ?? 0) * XP_SEQ
  + (f.curtidas ?? 0) * XP_CURTIDA + (f.bonusCurtidas ?? 0) * XP_BONUS + (f.curtidasIg ?? 0) * XP_CURTIDA_IG) / 200));
const diaBr = (ms) => new Date(ms - 3 * 36e5).toISOString().slice(0, 10);
const diaSeguinte = (d) => new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10);
// XP de batalha com teto diário (dia de Brasília em que a rodada acabou); devolve o que entrou de fato
const somarBatalha = (f, xp, quando) => {
  const d = diaBr(quando); if (f.batHoje?.d !== d) f.batHoje = { d, xp: 0 };
  const entra = Math.max(0, Math.min(xp, TETO_BAT - f.batHoje.xp));
  f.batHoje.xp += entra; f.xpBat = (f.xpBat ?? 0) + entra; return entra;
};
// transição: quem ainda não tem xpBat fica com o XP de batalha que já tinha (ninguém perde nível)
let transicao = false;
for (const f of Object.values(fichas)) if (f.xpBat === undefined) { f.xpBat = xpBatContado(f); transicao = true; }

// Atividade (estado/atividade.json, aba "🕒 Agora" do site): o que aconteceu com cada um e quanto XP ganhou.
// Só @ e números; o texto dos comentários nunca entra. 1ª vez (sem o arquivo) só marca quem já estava, sem eventos.
const atividadeAntiga = ler("atividade.json", null), primeiraVez = atividadeAntiga === null;
const eventos = [];
const anotar = (t, nome, tipo, xp, extra = {}) => { if (!primeiraVez && nome && !bloqueados.has(nome.toLowerCase())) eventos.push({ t, nome, tipo, ...(xp ? { xp } : {}), ...extra }); };
const nivelAntes = new Map(Object.entries(fichas).map(([n, f]) => [n, nivel(f)]));
const curtidasAntes = new Map(Object.entries(fichas).map(([n, f]) => [n, { c: f.curtidas ?? 0, b: f.bonusCurtidas ?? 0 }]));
const campeaoAntes = ler("top10.json", { lista: [] }).lista[0];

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

// curtidas novas no quarto (vindas da API acima)
for (const [nome, f] of Object.entries(fichas)) {
  const a = curtidasAntes.get(nome) ?? { c: 0, b: 0 }, dc = (f.curtidas ?? 0) - a.c, db = (f.bonusCurtidas ?? 0) - a.b;
  if (dc > 0) anotar(agora, nome, "curtidas", dc * XP_CURTIDA + Math.max(0, db) * XP_BONUS, { n: dc });
}

// 0) comentários viram XP: soma só dia e post ainda não contados (guarda os recentes para não contar duas vezes)
for (const t of trip) {
  if (t.inicial || bloqueados.has(t.nome.toLowerCase())) continue;
  const f0 = fichas[t.nome];
  if (!f0?.entrou) {   // 1ª vez que o robô vê a pessoa: embarcou
    const desde = Date.parse(t.desde ?? ""), quando = Number.isFinite(desde) && desde <= agora && desde > agora - 864e5 ? desde : agora;
    ficha(t.nome).entrou = primeiraVez && Number.isFinite(desde) ? desde : quando;
    if (!(t.dias?.length || t.posts?.length)) anotar(quando, t.nome, "entrou", 0);
    else t._embarcou = quando;
  }
  if (!t.dias?.length && !t.posts?.length) continue;
  const f = ficha(t.nome), vistos = (f.vistos ??= { d: [], p: [] });
  const novosD = (t.dias ?? []).filter((d) => !vistos.d.includes(d)), novosP = (t.posts ?? []).filter((p) => !vistos.p.includes(p));
  f.dias = (f.dias ?? 0) + novosD.length; f.posts = (f.posts ?? 0) + novosP.length;
  // 🔥 sequência: dia seguinte ao último soma 1; pulou um dia, recomeça
  let bonus = 0;
  for (const d of [...novosD].sort()) {
    if (f.seq && d <= f.seq.d) continue;
    f.seq = f.seq && d === diaSeguinte(f.seq.d) ? { d, n: f.seq.n + 1 } : { d, n: 1 };
    bonus += Math.min(f.seq.n - 1, SEQ_MAX);
  }
  f.bonusSeq = (f.bonusSeq ?? 0) + bonus;
  const xp = novosD.length * XP_DIA + novosP.length * XP_POST + bonus * XP_SEQ, seq = f.seq?.n > 1 && novosD.length ? { seq: f.seq.n } : {};
  if (t._embarcou) anotar(t._embarcou, t.nome, "entrou", xp, { posts: novosP.length });
  else if (xp) anotar(agora, t.nome, "comentou", xp, { posts: novosP.length, dia: novosD.length > 0, ...seq });
  delete t._embarcou;
  vistos.d = [...new Set([...vistos.d, ...novosD])].sort().slice(-400);   // a tripulação guarda tudo desde 26/11: nada pode ser esquecido e contado de novo
  vistos.p = [...new Set([...vistos.p, ...novosP])].slice(-3000);
}

// 0b) curtidas dos comentários no Instagram: soma só o que cresceu em cada comentário (o comentário some da lista depois de 2 semanas, o XP fica)
for (const t of trip) {
  if (t.inicial || bloqueados.has(t.nome.toLowerCase()) || !t.ig) continue;
  const f = ficha(t.nome), vistos = (f.igVistos ??= {});
  for (const [id, n] of Object.entries(t.ig)) {
    const antes = vistos[id] ?? 0, agoraN = Math.min(50, n | 0);
    if (agoraN > antes) { f.curtidasIg = (f.curtidasIg ?? 0) + (agoraN - antes); vistos[id] = agoraN; t._ig = (t._ig ?? 0) + agoraN - antes; }
  }
  if (t._ig) anotar(agora, t.nome, "curtidasIg", t._ig * XP_CURTIDA_IG, { n: t._ig });
  delete t._ig;
  const ids = Object.keys(vistos); if (ids.length > 5000) for (const id of ids.slice(0, ids.length - 5000)) delete vistos[id];
}

// 1) rodadas que já terminaram entram nas fichas e no histórico (só depois de passarem no site, para não estragar a surpresa)
for (const r of agenda.rodadas) {
  if (r.aplicada || r.inicio + r.duracao * 1000 > agora) continue;
  const res = r.resultado;
  const fim = r.inicio + r.duracao * 1000, ganho = new Map();
  // ⚔️ Batalha do Sigma (1 por dia, desde 21/12/2026) vale mais: participar +30, cada esmagada +20, vencer +200
  const xpP = r.sigma ? 30 : 3, xpE = r.sigma ? 20 : 10, xpV = r.sigma ? 200 : 60;
  for (const i of r.inscritos) if (i.nome && !bloqueados.has(i.nome.toLowerCase())) { ficha(i.nome).batalhas++; ganho.set(i.nome, xpP); }
  for (const [n, e] of Object.entries(res.esmagadas)) if (!bloqueados.has(n.toLowerCase())) { ficha(n).esmagou += e; ganho.set(n, (ganho.get(n) ?? 0) + e * xpE); }
  for (const n of res.esmagados) if (!bloqueados.has(n.toLowerCase())) ficha(n).esmagado++;
  if (res.vencedor && !bloqueados.has(res.vencedor.toLowerCase())) { ficha(res.vencedor).vitorias++; ganho.set(res.vencedor, (ganho.get(res.vencedor) ?? 0) + xpV); }
  const entrou = new Map([...ganho].map(([n, xp]) => [n, somarBatalha(ficha(n), xp, fim)]));
  if (res.vencedor && entrou.has(res.vencedor)) anotar(fim, res.vencedor, "venceu", entrou.get(res.vencedor), { esmagou: res.esmagadas[res.vencedor] ?? 0 });
  historico.push({ t: r.inicio + r.duracao * 1000, vencedor: res.vencedor, esmagadas: res.esmagadas, ...(r.sigma ? { sigma: true, ultimo: res.ultimo } : {}) });
  r.aplicada = true;
}
for (const b of bloqueados) delete fichas[b];
historico = historico.filter((h) => h.t > agora - 7 * 864e5).map((h) => ({ ...h, vencedor: bloqueados.has(String(h.vencedor).toLowerCase()) ? null : h.vencedor,
  esmagadas: Object.fromEntries(Object.entries(h.esmagadas).filter(([n]) => !bloqueados.has(n.toLowerCase()))) }));

// 2) planeja as próximas rodadas (até 40 min à frente)
agenda.rodadas = agenda.rodadas.filter((r) => r.inicio + (r.duracao + RESUMO + ESPERA) * 1000 > agora - (r.sigma ? 26 : 2) * 36e5);   // a do Sigma fica 1 dia (Reel)
// rodadas que começam daqui a mais de 12 min são refeitas (assim entra quem comentou agora);
// as mais próximas ficam como estão, porque o site pode já ter baixado a agenda
agenda.rodadas = agenda.rodadas.filter((r) => r.inicio <= agora + 12 * 60e3);
const tripulantes = trip.filter((t) => !bloqueados.has(t.nome.toLowerCase()));
const reais = tripulantes.filter((t) => !t.inicial);
const MAX_SIGMA = 220;   // teto de bonecos no convés (celular)
// ⚔️ desde 21/12/2026: UMA batalha por dia, às 20h (Brasília), com TODA a tripulação (no resto do dia o teto tem a corrida).
// Mesma conta do site (src/batalha.ts rodadaSigma e src/cena.ts inicioSigma): até 20 min depois das 20h ainda é a de hoje.
const vinteHoras = (ms) => { const d = new Date(ms - 3 * 36e5); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23); };
let iniSigma = vinteHoras(agora); if (agora >= iniSigma + 20 * 60e3) iniSigma += 864e5;
const embaralhar = (lista, r) => { const a = [...lista]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
if (!agenda.rodadas.some((r) => r.inicio === iniSigma)) {
  const seed = ((Math.floor(iniSigma / 1000) * 2654435761) ^ 0x51637a) >>> 0, r = rng(seed);
  const todos = embaralhar([...tripulantes].sort((a, b) => (a.nome < b.nome ? -1 : 1)), r).slice(0, MAX_SIGMA);
  const inscritos = todos.map((t) => {
    const f = ficha(t.nome);
    return { nome: t.nome, el: t.el ?? ELEMENTOS[Math.floor(r() * 3)], f: nivel(f) * 1e8 + f.vitorias * 1e4 + f.esmagou, h: t.humor ?? null };
  });
  const res = resultado(seed, inscritos, iniSigma);
  agenda.rodadas.push({ id: iso(iniSigma), seed, inicio: iniSigma, duracao: Math.round(res.duracao * 100) / 100, inscritos, resultado: res, sigma: true });
  agenda.rodadas.sort((a, b) => a.inicio - b.inicio);
}
for (const n of Object.keys(fichas)) { const f = fichas[n]; if (!f.esmagou && !f.esmagado && !f.vitorias && !f.batalhas && !f.dias && !f.posts && !f.curtidas && !f.curtidasIg && !f.entrou) delete fichas[n]; }
// subiu de nível neste ciclo
if (!transicao) for (const [nome, f] of Object.entries(fichas)) { const n = nivel(f), a = nivelAntes.get(nome) ?? 1; if (n > a) anotar(agora + 1, nome, "nivel", 0, { nivel: n }); }

// 3) Top 10 das últimas 24 h (vitórias, depois esmagadas)
const soma = new Map();
for (const h of historico) {
  if (h.t < agora - 864e5) continue;
  for (const [n, e] of Object.entries(h.esmagadas)) { const x = soma.get(n) ?? { v: 0, e: 0 }; x.e += e; soma.set(n, x); }
  if (h.vencedor) { const x = soma.get(h.vencedor) ?? { v: 0, e: 0 }; x.v++; soma.set(h.vencedor, x); }
}
const top = [...soma].map(([nome, x]) => ({ nome, vitorias: x.v, esmagadas: x.e })).sort((a, b) => b.vitorias - a.vitorias || b.esmagadas - a.esmagadas).slice(0, 10);

// novo campeão do dia
if (top[0]?.vitorias && top[0].nome !== campeaoAntes?.nome) anotar(agora + 2, top[0].nome, "campeao", 0);
// guarda os 150 mais recentes dos últimos 3 dias (sem quem pediu para sair)
const atividade = [...eventos, ...((atividadeAntiga?.eventos) ?? [])]
  .filter((e) => e.t > agora - 3 * 864e5 && !bloqueados.has(String(e.nome).toLowerCase()))
  .sort((a, b) => b.t - a.t).slice(0, 150);
gravar("atividade.json", { atualizado: iso(agora), eventos: atividade });

agenda.atualizado = iso(agora);
gravar("agenda.json", agenda); gravar("fichas.json", fichas); gravar("historico.json", historico);
gravar("top10.json", { atualizado: iso(agora), lista: top });
console.log(`agenda: ${agenda.rodadas.length} rodadas (${agenda.rodadas.filter((r) => r.inicio > agora).length} futuras) · tripulantes ${tripulantes.length} (${reais.length} reais) · fichas ${Object.keys(fichas).length} · top ${top.length}`);
