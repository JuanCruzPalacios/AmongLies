import { censor } from '@amonglies/shared';

export const STATEMENT_MIN = 5;
export const STATEMENT_MAX = 120;
/** Bonus para el autor si nadie adivinó su mentira. */
export const NOBODY_GUESSED_BONUS = 2;

/** Valida las tres frases y cuál es la mentira. Los insultos se censuran. */
export function validateStatements(
  raw: unknown,
): { ok: true; statements: string[]; lieIndex: number } | { ok: false } {
  if (typeof raw !== 'object' || raw === null) return { ok: false };
  const { statements, lieIndex } = raw as Record<string, unknown>;
  if (!Array.isArray(statements) || statements.length !== 3)
    return { ok: false };
  if (typeof lieIndex !== 'number' || ![0, 1, 2].includes(lieIndex))
    return { ok: false };
  const clean: string[] = [];
  for (const s of statements) {
    if (typeof s !== 'string') return { ok: false };
    const text = s.trim().replace(/\s+/g, ' ');
    if (text.length < STATEMENT_MIN || text.length > STATEMENT_MAX)
      return { ok: false };
    clean.push(censor(text));
  }
  return { ok: true, statements: clean, lieIndex };
}

/**
 * Puntos de una presentación: +1 a cada uno que adivinó la mentira; el autor
 * suma +1 por cada uno que no la adivinó (votó otra frase o no votó), y un bonus
 * si no la adivinó nadie.
 */
export function scorePresentation(
  authorId: string,
  lieIndex: number,
  votes: Record<string, number>,
  voterIds: string[],
): Record<string, number> {
  const points: Record<string, number> = { [authorId]: 0 };
  let guessed = 0;
  for (const voter of voterIds) {
    if (voter === authorId) continue;
    if (votes[voter] === lieIndex) {
      points[voter] = 1;
      guessed++;
    } else {
      points[voter] = 0;
      points[authorId]++;
    }
  }
  if (guessed === 0 && voterIds.some((v) => v !== authorId))
    points[authorId] += NOBODY_GUESSED_BONUS;
  return points;
}
