import type { PartyPlayerView, PartySettings } from './party';

/**
 * Onda (versión individual de Wavelength): hay una escala entre dos extremos y
 * un punto secreto de 0 a 100. El psíquico, que lo ve, da una pista; cada uno,
 * por su cuenta, marca en su dial dónde cree que está. Suma según la distancia,
 * y el psíquico suma el promedio de lo que hicieron los demás.
 */
export type WavePhase = 'clue' | 'guessing' | 'reveal';

export interface WaveSettings extends PartySettings {
  clueTimeSeconds: number;
  guessTimeSeconds: number;
  /** Cuántos son psíquicos por ronda (0 = todos). En el modo aleatorio, 2. */
  psychicsPerRound: number;
}

export interface WaveScale {
  /** El extremo del 0. */
  left: string;
  /** El extremo del 100. */
  right: string;
}

export interface WaveReveal {
  target: number;
  guesses: Record<string, number>;
  points: Record<string, number>;
}

export interface WavePlayerView
  extends PartyPlayerView<'wave', WavePhase, WaveSettings> {
  scale: WaveScale;
  psychicId: string | null;
  turnNumber: number;
  totalTurns: number;
  /** El punto secreto: sólo lo ve el psíquico (y todos en la revelación). */
  target: number | null;
  /** La pista del psíquico (null = todavía no la dio). */
  clue: string | null;
  /** Lo que marcaste (null = todavía no confirmaste). */
  myGuess: number | null;
  guessCount: number;
  reveal: WaveReveal | null;
}
