// A que horas é a Batalha do Sigma. Site e robô leem daqui; o robô em Python lê o mesmo horario.json (robo/horario.py).
// A troca vale por DIA (Brasília), então dá para publicar antes: na virada do dia marcado todos mudam juntos.
import dados from "./horario.json" with { type: "json" };

export type Horario = { antes: number; depois: number; troca: string | null; reel: Record<string, string[]> };
export const HORARIO = dados as unknown as Horario;
const DIA = 864e5, BRT = 3 * 36e5;
export const TOLERANCIA = 20 * 60e3;   // até 20 min depois do início ainda é "a batalha de agora"

/** dia de Brasília: "2026-12-29" */
export const diaDe = (ms: number) => new Date(ms - BRT).toISOString().slice(0, 10);
/** hora (Brasília) da batalha daquele dia */
export const horaDoDia = (dia: string, h: Horario = HORARIO) => (h.troca && dia >= h.troca ? h.depois : h.antes);
/** instante em que começa a batalha daquele dia */
export const batalhaDoDia = (dia: string, h: Horario = HORARIO) => Date.parse(dia + "T00:00:00Z") + BRT + horaDoDia(dia, h) * 36e5;
/** início da batalha de agora ou da próxima. `feita` = início da que já terminou (essa não volta) */
export function proximaBatalha(ms: number, feita = 0, h: Horario = HORARIO) {
  for (let k = 0; ; k++) {   // olha dia por dia: no dia da troca a distância não é de 24 h
    const ini = batalhaDoDia(diaDe(ms + k * DIA), h);
    if (ms < ini + TOLERANCIA && ini > feita) return ini;
  }
}
/** "às 20h" ou "ao meio-dia" (da próxima batalha: depois da última das 20h já anuncia a nova) */
export const textoHora = (ms: number, h: Horario = HORARIO) => { const n = horaDoDia(diaDe(proximaBatalha(ms, 0, h)), h); return n === 12 ? "ao meio-dia" : `às ${n}h`; };
/** aviso nos 3 dias antes da troca; "" fora disso */
export function avisoTroca(ms: number, h: Horario = HORARIO) {
  if (!h.troca) return "";
  const falta = batalhaDoDia(h.troca, h) - ms; if (falta <= 0 || falta > 3 * DIA + 12 * 36e5) return "";
  const [, m, d] = h.troca.split("-"); return `A partir de ${d}/${m} a batalha muda para ${h.depois === 12 ? "o meio-dia" : `as ${h.depois}h`}`;
}
