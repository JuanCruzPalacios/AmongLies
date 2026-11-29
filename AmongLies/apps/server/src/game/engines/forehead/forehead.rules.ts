import type { ForeheadAnswer, ForeheadCard } from '@amonglies/shared';
import { censor } from '@amonglies/shared';

export const QUESTION_MIN = 3;
export const QUESTION_MAX = 120;
/** Intentos para adivinar la palabra (en el modo edad hay uno solo). */
export const WORD_GUESSES = 3;
export const AGE_MIN = 5;
export const AGE_MAX = 90;

const ARTICLES = new Set([
  'el',
  'la',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
  'the',
  'a',
  'an',
]);

/** Minúsculas, sin tildes, sin signos y sin artículos. */
export function normalizeGuess(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9ñ ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !ARTICLES.has(w))
    .join(' ');
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = tmp;
    }
  }
  return row[b.length];
}

/** Sin plural simple: "perros" → "perro", "lápices" queda como está. */
function singular(word: string): string {
  return word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word;
}

/** ¿Lo que escribió es la carta? Acepta sinónimos, plurales y un error de tipeo en palabras largas. */
export function matchesCard(guess: string, card: ForeheadCard): boolean {
  const g = singular(normalizeGuess(guess));
  if (!g) return false;
  return [card.word, ...(card.aliases ?? [])].some((option) => {
    const o = singular(normalizeGuess(option));
    if (g === o) return true;
    return o.length >= 5 && editDistance(g, o) <= 1;
  });
}

/** Valida una pregunta. Los insultos se censuran. */
export function validateQuestion(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.trim().replace(/\s+/g, ' ');
  if (text.length < QUESTION_MIN || text.length > QUESTION_MAX) return null;
  return censor(text);
}

/** La respuesta de la mayoría (empate o nadie sabe = "no se sabe"). */
export function majority(answers: ForeheadAnswer[]): {
  answer: ForeheadAnswer;
  yes: number;
  no: number;
} {
  const yes = answers.filter((a) => a === 'yes').length;
  const no = answers.filter((a) => a === 'no').length;
  const answer: ForeheadAnswer = yes > no ? 'yes' : no > yes ? 'no' : 'unknown';
  return { answer, yes, no };
}

/** Puntos por adivinar la palabra: más si usó pocas preguntas. */
export function wordPoints(questionsAsked: number): number {
  return Math.max(2, 6 - Math.floor(questionsAsked / 2));
}

/** Puntos por la edad: 3 exacta, 2 a 5 años o menos, 1 a 10 o menos. */
export function agePoints(guess: number, age: number): number {
  const d = Math.abs(guess - age);
  if (d === 0) return 3;
  if (d <= 5) return 2;
  if (d <= 10) return 1;
  return 0;
}
