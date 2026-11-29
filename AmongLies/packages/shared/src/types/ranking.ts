import type { PartyPlayerView, PartySettings } from './party';

/**
 * Ranking secreto: cada jugador recibe un número secreto del 1 al 100 y escribe
 * una palabra que lo represente en la escala del tema. Después cada uno, por su
 * cuenta, ordena las palabras de todos de menor a mayor. Suma por ordenar bien y
 * por escribir una palabra que los demás supieron ubicar.
 */
export type RankingPhase = 'writing' | 'ordering';

export interface RankingSettings extends PartySettings {
  writeTimeSeconds: number;
  orderTimeSeconds: number;
  /** Las palabras se muestran con su autor (más fácil y más social). */
  showAuthors: boolean;
}

export interface RankingTheme {
  title: string;
  /** Qué significa el 1. */
  low: string;
  /** Qué significa el 100. */
  high: string;
}

/** Una palabra para ordenar. El id no revela al autor ni el número. */
export interface RankingCard {
  id: string;
  text: string;
  /** Sólo si `showAuthors`, o al terminar la ronda. */
  authorId: string | null;
}

export interface RankingRevealedCard extends RankingCard {
  authorId: string;
  number: number;
}

export interface RankingPlayerResult {
  /** Puntos por ordenar (pares bien ordenados, sobre 10). */
  orderPoints: number;
  /** Puntos por comunicar (jugadores que ubicaron su palabra en el lugar exacto). */
  communicatePoints: number;
  /** El orden que mandó (ids de cartas), o null si no ordenó a tiempo. */
  order: string[] | null;
}

export interface RankingRoundResult {
  theme: RankingTheme;
  /** Las cartas en el orden real, de menor a mayor. */
  cards: RankingRevealedCard[];
  players: Record<string, RankingPlayerResult>;
}

export interface RankingPlayerView
  extends PartyPlayerView<'ranking', RankingPhase, RankingSettings> {
  theme: RankingTheme;
  /** Tu número secreto (sólo lo ves vos). */
  myNumber: number | null;
  /** La palabra que escribiste (null = todavía no). */
  myWord: string | null;
  /** Cuántos ya escribieron o ya ordenaron, según la fase. */
  doneCount: number;
  /** Las palabras para ordenar (en la fase de orden), mezcladas. */
  cards: RankingCard[];
  /** El orden que mandaste en esta ronda (null = todavía no). */
  myOrder: string[] | null;
  /** Resultado de la ronda: sólo en la pantalla de puntos. */
  lastResult: RankingRoundResult | null;
}
