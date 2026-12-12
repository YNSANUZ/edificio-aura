// Motor da batalha 🪨📄✂️, sem gráficos: dada a semente e os inscritos, dá SEMPRE o mesmo resultado
// (no site de qualquer pessoa e no robô). Só usa + - * / e Math.sqrt, que são exatos em todo navegador.
// Usado pelo site (src/batalha.ts) e pelo robô (robo/agenda.mjs).

export type El = "pedra" | "papel" | "tesoura";
export const VENCE: Record<El, El> = { pedra: "tesoura", tesoura: "papel", papel: "pedra" };
export const ELEMENTOS: El[] = ["pedra", "papel", "tesoura"];

export const DT = 0.05;        // passo fixo (20 por segundo)
export const ENTRADA = 6.5;    // segundos aparecendo antes de andar
export const TREGUA = 11;      // ninguém esmaga antes disso
export const PULO = 0.75;      // duração do pulo que esmaga
export const RAIO = 15.4;      // área do convés onde andam (convés sem bancos desde 12/12/2026)
export const RAIO_ANTIGO = 12.2;
export const CORTE_RAIO = 1797105600000;   // 12/12/2026 17:00 (Brasília): rodadas antes disso usam o raio antigo
/** raio da rodada pelo horário de início (sem início = raio novo) */
export const raioDe = (inicio?: number) => (inicio != null && inicio < CORTE_RAIO ? RAIO_ANTIGO : RAIO);
export const RESUMO = 12.8;    // resumo depois do fim (aparece, fica 10 s, some)
export const ESPERA = 60;      // contagem até a próxima
export const LIMITE = 900;     // segurança: nenhuma rodada passa de 15 min

export type InscritoSim = { nome: string | null; el: El; f: number };   // f = força no mata-mata (nível, vitórias, abates)
export type Evento = { t: number; v: number; p: number; vx: number; vz: number; px: number; pz: number };
export type LutadorSim = InscritoSim & { x: number; z: number; ax: number; az: number; dx: number; dz: number; vel: number; vivo: boolean; livreEm: number; esmagou: number };

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function criarSim(seed: number, inscritos: InscritoSim[], inicio?: number) {
  const r = rng(seed), R = raioDe(inicio);
  const ponto = () => { for (;;) { const x = (r() * 2 - 1) * R, z = (r() * 2 - 1) * R; if (x * x + z * z <= R * R) return { x, z }; } };
  const L: LutadorSim[] = [];
  for (const ins of inscritos) {
    let p = ponto();
    for (let k = 0; k < 40 && L.some((o) => (o.x - p.x) * (o.x - p.x) + (o.z - p.z) * (o.z - p.z) < 4.84); k++) p = ponto();
    const a = ponto();
    L.push({ ...ins, x: p.x, z: p.z, ax: a.x, az: a.z, dx: 0, dz: 1, vel: 0.5 + r() * 0.3, vivo: true, livreEm: 0, esmagou: 0 });
  }
  const eventos: Evento[] = [];
  const pulos: Array<{ ate: number; v: LutadorSim; p: LutadorSim }> = [];
  let n = 0, t = 0, final = -1, fim = -1;

  const vivos = () => L.filter((l) => l.vivo).length;
  const ocupado = () => L.some((l) => l.vivo && l.livreEm > t) || pulos.length > 0;

  function esmagar(v: LutadorSim, p: LutadorSim) {
    v.livreEm = p.livreEm = t + PULO; p.vivo = false; v.esmagou++;
    eventos.push({ t, v: L.indexOf(v), p: L.indexOf(p), vx: v.x, vz: v.z, px: p.x, pz: p.z });
    pulos.push({ ate: t + PULO, v, p });
  }

  function passo() {
    if (fim >= 0) return;
    n++; t = n * DT;
    for (let i = pulos.length - 1; i >= 0; i--) if (pulos[i].ate <= t) { const { v, p } = pulos[i]; v.x = p.x; v.z = p.z; pulos.splice(i, 1); }
    if (t < ENTRADA) return;
    for (const l of L) {
      if (!l.vivo || l.livreEm > t) continue;
      // depois de um tempo, todos caçam a presa mais perto (para a rodada sempre acabar)
      if (t > 180 || (final >= 0 && t - final > 60)) {
        let melhor: LutadorSim | null = null, d = 1e9;
        for (const o of L) if (o.vivo && o !== l && (final >= 0 || o.el === VENCE[l.el])) { const dd = (o.x - l.x) * (o.x - l.x) + (o.z - l.z) * (o.z - l.z); if (dd < d) { d = dd; melhor = o; } }
        if (melhor && r() < 0.012) { l.ax = melhor.x; l.az = melhor.z; }
      }
      const dx = l.ax - l.x, dz = l.az - l.z, dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 0.3) { const a = ponto(); l.ax = a.x; l.az = a.z; continue; }
      const s = Math.min(dist, l.vel * DT) / dist;
      l.x += dx * s; l.z += dz * s; l.dx = dx; l.dz = dz;
    }
    if (t > TREGUA) {
      for (let i = 0; i < L.length; i++) {
        const a = L[i]; if (!a.vivo || a.livreEm > t) continue;
        for (let j = i + 1; j < L.length; j++) {
          const b = L[j]; if (!b.vivo || b.livreEm > t || (a.el === b.el && final < 0)) continue;
          if ((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z) > 0.8) continue;
          if (a.el === b.el) { if (a.f + a.esmagou + r() * 0.5 >= b.f + b.esmagou + r() * 0.5) esmagar(a, b); else esmagar(b, a); }
          else if (VENCE[a.el] === b.el) esmagar(a, b); else esmagar(b, a);
          break;
        }
      }
    }
    if (!ocupado()) {
      const els = new Set(L.filter((l) => l.vivo).map((l) => l.el));
      if (final < 0 && els.size <= 1) final = t;
      if (final >= 0 && vivos() <= 1) fim = t;
    }
    if (t >= LIMITE && fim < 0) fim = t;
  }

  return {
    lutadores: L, eventos, passo,
    get t() { return t; }, get final() { return final; }, get fim() { return fim; },
    /** avança até o tempo `ate` (segundos desde o início da rodada) */
    avancar(ate: number) { while (t + DT <= ate + 1e-9 && fim < 0) passo(); },
  };
}

/** Roda a rodada inteira de uma vez (usado pelo robô para saber duração e resultado). */
export function resultado(seed: number, inscritos: InscritoSim[], inicio?: number) {
  const s = criarSim(seed, inscritos, inicio);
  while (s.fim < 0) s.passo();
  const L = s.lutadores, vivos = L.filter((l) => l.vivo);
  const destaque = L.filter((l) => l.nome).sort((a, b) => b.esmagou - a.esmagou)[0];
  return {
    duracao: s.fim,
    elementoVencedor: vivos[0]?.el ?? null,
    ultimo: vivos[0]?.nome ?? null,
    vencedor: destaque && destaque.esmagou ? destaque.nome : null,   // a vitória é de quem mais esmagou
    esmagadas: Object.fromEntries(L.filter((l) => l.nome && l.esmagou).map((l) => [l.nome!, l.esmagou])),
    esmagados: L.filter((l) => l.nome && !l.vivo).map((l) => l.nome!),
  };
}
