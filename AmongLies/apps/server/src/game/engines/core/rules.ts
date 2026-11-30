import type { PartidaEndReason } from '@amonglies/shared';

// El máximo de impostores está en shared: lo usan también el lobby y el modo aleatorio.
export { maxImpostorsFor } from '@amonglies/shared';

export interface PartidaStatus {
  activeImpostors: number;
  activeInnocents: number;
  /** Ronda que acaba de terminar (1-based). */
  round: number;
  /** 0 = sin límite. */
  maxRounds: number;
}

/** Devuelve por qué termina la partida, o null si sigue. */
export function getPartidaEndReason(
  status: PartidaStatus,
): PartidaEndReason | null {
  if (status.activeImpostors === 0) return 'impostors-eliminated';
  if (status.activeImpostors >= status.activeInnocents) return 'parity';
  if (status.maxRounds > 0 && status.round >= status.maxRounds)
    return 'max-rounds';
  return null;
}
