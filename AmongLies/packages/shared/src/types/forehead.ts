import type { PartyPlayerView, PartySettings } from './party';

/**
 * En la frente: cada turno, un jugador tiene una carta "en la frente" que ven
 * todos menos él. Hace preguntas de sí o no, los demás responden con botones
 * (gana la mayoría) y trata de adivinarla. En el modo edad, la carta es una
 * edad y se adivina con un número: suma según qué tan cerca quedó.
 */
export type ForeheadPhase = 'asking' | 'answering' | 'reveal';
export type ForeheadMode = 'word' | 'age';
export type ForeheadAnswer = 'yes' | 'no' | 'unknown';

export interface ForeheadSettings extends PartySettings {
  mode: ForeheadMode;
  /** Cuántas preguntas puede hacer en su turno. */
  questions: number;
  /** Tiempo para preguntar o arriesgar (por pregunta). */
  askTimeSeconds: number;
  /** Cuántos tienen la carta por ronda (0 = todos). En el modo aleatorio, 2. */
  guessersPerRound: number;
}

export interface ForeheadQuestion {
  text: string;
  answer: ForeheadAnswer;
  yes: number;
  no: number;
}

export interface ForeheadReveal {
  card: string;
  correct: boolean;
  /** El último intento (en el modo edad, el número que dijo). */
  guess: string | null;
  points: Record<string, number>;
}

export interface ForeheadPlayerView
  extends PartyPlayerView<'forehead', ForeheadPhase, ForeheadSettings> {
  guesserId: string | null;
  turnNumber: number;
  totalTurns: number;
  /** La carta: la ven todos menos el que la tiene (hasta la revelación). */
  card: string | null;
  history: ForeheadQuestion[];
  /** La pregunta que se está respondiendo. */
  currentQuestion: string | null;
  myAnswer: ForeheadAnswer | null;
  answerCount: number;
  questionsLeft: number;
  guessesLeft: number;
  wrongGuesses: string[];
  reveal: ForeheadReveal | null;
}
