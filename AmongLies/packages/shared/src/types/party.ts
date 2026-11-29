import type { GameId } from './game';

/**
 * Juegos de rondas con puntaje individual (Ranking secreto, Dos verdades, Onda,
 * En la frente). No tienen impostores ni votación para expulsar: cada ronda
 * reparte puntos a cada jugador. Todos se pueden jugar como una sola ronda, que
 * es lo que usa el modo aleatorio.
 */

/** Fases comunes: los puntos de la ronda y el final del juego. */
export type PartyCommonPhase = 'round-end' | 'game-end';

export interface PartySettings {
  rounds: number;
}

/** Lo que ve cada jugador en cualquier juego de rondas (cada juego le suma lo suyo). */
export interface PartyPlayerView<
  TGame extends GameId,
  TPhase extends string,
  TSettings extends PartySettings,
> {
  gameId: TGame;
  phase: TPhase | PartyCommonPhase;
  round: number;
  totalRounds: number;
  /** Puntos acumulados. */
  scores: Record<string, number>;
  /** Puntos de la última ronda terminada (se muestran como "+N"). */
  roundPoints: Record<string, number>;
  /** Quiénes ya tocaron "Seguir" en la pantalla de puntos de la ronda. */
  continueVotes: string[];
  /** ms que faltan para que termine la fase actual (null = sin límite). */
  timeLeftMs: number | null;
  settings: TSettings;
  /** La partida está congelada porque se desconectó un jugador. */
  paused: boolean;
}
