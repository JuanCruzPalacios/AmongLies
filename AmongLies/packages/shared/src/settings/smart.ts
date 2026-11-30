import type { GameDefinition, GameSettingsValues } from '../types/game';
import { recommendedImpostors } from '../utils/impostors';

/**
 * Ajuste inteligente de cada juego jugado solo (fuera del modo aleatorio): los
 * valores por defecto se adaptan a la cantidad de jugadores. Con 4 jugadores
 * quedan como los del schema; con más, más impostores y más tiempo.
 */

export function schemaDefaults(def: GameDefinition): GameSettingsValues {
  const values: GameSettingsValues = {};
  for (const schema of def.settingsSchema) values[schema.key] = schema.default;
  return values;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));

/** Deja todos los números dentro del rango de su schema. */
export function clampToSchema(def: GameDefinition, values: GameSettingsValues): GameSettingsValues {
  for (const schema of def.settingsSchema) {
    const v = values[schema.key];
    if (schema.type === 'number' && typeof v === 'number')
      values[schema.key] = clamp(v, schema.min ?? -Infinity, schema.max ?? Infinity);
  }
  return values;
}

export function smartGameSettings(def: GameDefinition, players: number): GameSettingsValues {
  const n = Math.max(players, def.minPlayers);
  const values = schemaDefaults(def);
  if (def.kind === 'deduction') {
    values.impostorCount = recommendedImpostors(n);
    // Más gente, más para hablar y para votar.
    values.discussionTimeSeconds = clamp(120 + 10 * Math.max(0, n - 6), 120, 240);
    values.votingTimeSeconds = clamp(30 + 3 * Math.max(0, n - 8), 30, 60);
  }
  if (def.id === 'ranking') values.orderTimeSeconds = clamp(40 + 8 * n, 90, 180);
  if (def.id === 'truths') values.voteTimeSeconds = clamp(12 + 2 * n, 20, 40);
  return clampToSchema(def, values);
}
