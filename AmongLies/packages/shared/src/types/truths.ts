import type { PartyPlayerView, PartySettings } from './party';

/**
 * Dos verdades y una mentira: cada jugador escribe tres frases sobre sí mismo
 * (dos verdaderas y una falsa). Por turnos se presentan las frases de cada uno,
 * los demás pueden preguntarle por el chat y después votan cuál es la mentira.
 * Suma quien la adivina y, por cada uno que no la adivinó, el autor.
 */
export type TruthsPhase = 'writing' | 'questioning' | 'voting' | 'reveal';

export interface TruthsSettings extends PartySettings {
  writeTimeSeconds: number;
  /** 0 = sin interrogatorio: se pasa directo a votar. */
  questionTimeSeconds: number;
  voteTimeSeconds: number;
  /** Cuántos presentan por ronda (0 = todos). En el modo aleatorio, 2. */
  presentersPerRound: number;
}

export interface TruthsReveal {
  /** Índice de la mentira en el orden en que se mostraron las frases. */
  lieIndex: number;
  /** Qué frase votó cada uno (índice en el orden mostrado). */
  votes: Record<string, number>;
  /** Puntos que dio esta presentación. */
  points: Record<string, number>;
}

export interface TruthsPlayerView
  extends PartyPlayerView<'truths', TruthsPhase, TruthsSettings> {
  /** Tus frases y cuál es tu mentira (null = todavía no las escribiste). */
  myStatements: { statements: string[]; lieIndex: number } | null;
  /** Cuántos ya escribieron sus frases. */
  submittedCount: number;
  /** Quién presenta ahora. */
  presenterId: string | null;
  presentationNumber: number;
  totalPresentations: number;
  /** Las frases del que presenta, mezcladas (las mismas para todos). */
  statements: string[];
  /** Tu voto en esta presentación (índice). */
  myVote: number | null;
  voteCount: number;
  /** Sólo en la revelación. */
  reveal: TruthsReveal | null;
}
