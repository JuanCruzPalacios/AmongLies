/**
 * Máximo de impostores para que la partida no empiece ya ganada:
 * tiene que haber más inocentes que impostores.
 */
export function maxImpostorsFor(playerCount: number): number {
  return Math.max(0, Math.floor((playerCount - 1) / 2));
}

/**
 * Impostores recomendados según la cantidad de jugadores: uno cada ~4 jugadores
 * (4–6 → 1, 7–10 → 2, 11–14 → 3, 15 o más → 4), siempre menos que los inocentes.
 */
export function recommendedImpostors(playerCount: number): number {
  const byGroup = playerCount <= 6 ? 1 : Math.min(4, Math.ceil((playerCount - 2) / 4));
  return Math.max(1, Math.min(byGroup, maxImpostorsFor(playerCount)));
}
