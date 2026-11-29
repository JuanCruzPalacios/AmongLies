import { RANKING_HINT_WORDS, containsProfanity } from '@amonglies/shared';

export const RANKING_WORD_MIN = 2;
export const RANKING_WORD_MAX = 40;
/** Puntaje máximo por ordenar en una ronda. */
export const RANKING_ORDER_MAX_POINTS = 10;

/**
 * Números del 1 al 100 sin repetir y separados por al menos `minGap`, para que
 * no haya empates imposibles de distinguir. Si no entran (muchos jugadores), se
 * achica la separación.
 */
export function dealNumbers(
  count: number,
  minGap = 5,
  random: () => number = Math.random,
): number[] {
  for (let gap = minGap; gap >= 1; gap--) {
    const picked: number[] = [];
    const candidates = Array.from({ length: 100 }, (_, i) => i + 1);
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    for (const n of candidates) {
      if (picked.every((p) => Math.abs(p - n) >= gap)) picked.push(n);
      if (picked.length === count) return picked;
    }
  }
  throw new Error(
    `No se pueden repartir ${count} números distintos del 1 al 100`,
  );
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export type RankingWordError =
  | 'word_invalid'
  | 'word_has_number'
  | 'word_not_allowed';

/** Valida la palabra que representa el número: largo, sin números ni pistas, sin insultos. */
export function validateRankingWord(
  raw: unknown,
): { ok: true; word: string } | { ok: false; error: RankingWordError } {
  if (typeof raw !== 'string') return { ok: false, error: 'word_invalid' };
  const word = raw.trim().replace(/\s+/g, ' ');
  if (word.length < RANKING_WORD_MIN || word.length > RANKING_WORD_MAX)
    return { ok: false, error: 'word_invalid' };
  if (/\d/.test(word)) return { ok: false, error: 'word_has_number' };
  const tokens = normalize(word).split(/[^a-zñ]+/);
  if (tokens.some((t) => RANKING_HINT_WORDS.includes(t)))
    return { ok: false, error: 'word_has_number' };
  if (containsProfanity(word)) return { ok: false, error: 'word_not_allowed' };
  return { ok: true, word };
}

/**
 * Puntos por ordenar: proporción de pares de cartas que quedaron en el orden
 * correcto entre sí, sobre `RANKING_ORDER_MAX_POINTS`. Es más justo que contar
 * posiciones exactas: un error al principio no arruina todo lo demás.
 */
export function orderScore(order: string[], realOrder: string[]): number {
  const rank = new Map(realOrder.map((id, i) => [id, i]));
  const ids = order.filter((id) => rank.has(id));
  let total = 0;
  let correct = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      total++;
      if (rank.get(ids[i])! < rank.get(ids[j])!) correct++;
    }
  }
  if (total === 0) return 0;
  return Math.round((RANKING_ORDER_MAX_POINTS * correct) / total);
}

export interface RankingScore {
  orderPoints: number;
  communicatePoints: number;
}

/**
 * Puntaje de la ronda. Cada jugador suma por ordenar (`orderScore`) y el autor de
 * cada carta suma 1 por cada otro jugador que la ubicó en su posición exacta.
 */
export function scoreRankingRound(
  realOrder: string[],
  orders: Record<string, string[] | null>,
  authorOf: Record<string, string>,
  playerIds: string[],
): Record<string, RankingScore> {
  const scores: Record<string, RankingScore> = {};
  for (const id of playerIds)
    scores[id] = { orderPoints: 0, communicatePoints: 0 };

  for (const playerId of playerIds) {
    const order = orders[playerId];
    if (!order) continue;
    scores[playerId].orderPoints = orderScore(order, realOrder);
    order.forEach((cardId, index) => {
      const author = authorOf[cardId];
      if (
        realOrder[index] === cardId &&
        author &&
        author !== playerId &&
        scores[author]
      )
        scores[author].communicatePoints++;
    });
  }
  return scores;
}
