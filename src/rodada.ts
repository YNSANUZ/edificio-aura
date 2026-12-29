// Monta a Batalha do Sigma do dia: mesma semente, mesma ordem e mesmos times em qualquer aparelho. Usado pelo robô e pelo site.
import { rng, ELEMENTOS, type El, type InscritoSim } from "./sim.ts";
export const MAX_SIGMA = 220;   // teto de lutadores (celular); acima disso, sorteia quem entra
export type Inscrito = InscritoSim & { h: string | null };
export const sementeDe = (inicio: number) => ((Math.floor(inicio / 1000) * 2654435761) ^ 0x51637a) >>> 0;
/** `forca(nome)` = nível * 1e8 + vitórias * 1e4 + esmagadas (desempate do mata-mata) */
export function montarRodada<T extends { nome: string; el?: El | null; humor?: string | null }>(inicio: number, gente: T[], forca: (nome: string) => number) {
  const seed = sementeDe(inicio), r = rng(seed), a = [...gente].sort((x, y) => (x.nome < y.nome ? -1 : 1));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const inscritos: Inscrito[] = a.slice(0, MAX_SIGMA).map((t) => ({ nome: t.nome, el: t.el ?? ELEMENTOS[Math.floor(r() * 3)], f: forca(t.nome), h: t.humor ?? null }));
  return { id: new Date(inicio).toISOString(), seed, inicio, inscritos };
}
