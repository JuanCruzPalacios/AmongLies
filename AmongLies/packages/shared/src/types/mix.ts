import type { GameId } from './game';
import type { DeductionView, PartyView } from './events';

/**
 * Modo aleatorio: se sortea un juego, se juega una ronda corta (una partida con
 * tope de rondas en los de impostor, una ronda en los de rondas), se suman los
 * puntos a un marcador general y sale otro juego, sin repetir el anterior.
 */
export type MixPhase = 'playing' | 'intermission' | 'game-end';

/** Ajustes: cuántos juegos y cuáles entran en el sorteo (`include_<id>`). */
export type MixSettings = { games: number } & Record<string, unknown>;

export interface MixPlayerView {
  gameId: 'mix';
  phase: MixPhase;
  /** Número del juego actual (empieza en 1). */
  gameNumber: number;
  totalGames: number;
  /** El juego que se está jugando (o el último que se jugó). */
  currentGameId: GameId | null;
  /** La vista del juego en curso (null entre juegos). */
  current: DeductionView | PartyView | null;
  /** Marcador general. */
  scores: Record<string, number>;
  /** Puntos del último juego terminado. */
  lastGamePoints: Record<string, number>;
  continueVotes: string[];
  timeLeftMs: number | null;
  paused: boolean;
  settings: MixSettings;
}
