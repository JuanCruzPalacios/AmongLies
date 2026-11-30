import type { GameDefinition, GameSettingsValues } from '../types/game';
import { schemaDefaults, smartGameSettings } from './smart';

/**
 * Los ajustes de la sala salen de tres capas, de menor a mayor prioridad:
 *  1. el ajuste inteligente para la cantidad de jugadores,
 *  2. lo que el admin usó la última vez con ese juego y esa cantidad (si tiene cuenta),
 *  3. lo que cambió en este lobby. `null` en esta capa = "volver al inteligente"
 *     (también ignora lo recordado).
 */

/** Qué ajustes vienen de cada capa (para mostrarlo en el lobby). */
export interface GameSettingsMeta {
  /** Para cuántos jugadores está calculado el ajuste inteligente. */
  players: number;
  /** Ajustes cambiados en este lobby. */
  manual: string[];
  /** Ajustes que vienen de la última vez (con esta cantidad de jugadores). */
  remembered: string[];
}

/** Lista de palabras elegidas: no es parte del ajuste inteligente ni se recuerda. */
const WORD_LISTS = 'selectedWordLists';

/** La capa 1. En el modo aleatorio son los del schema: cada juego se adapta al jugarse. */
export function smartBase(def: GameDefinition, players: number): GameSettingsValues {
  return def.kind === 'mix' ? schemaDefaults(def) : smartGameSettings(def, players);
}

export function layerSettings(
  base: GameSettingsValues,
  remembered: GameSettingsValues,
  manual: GameSettingsValues,
): { values: GameSettingsValues; manual: string[]; remembered: string[] } {
  const values = { ...base };
  const rememberedKeys: string[] = [];
  for (const [key, value] of Object.entries(remembered)) {
    if (key in manual) continue;
    values[key] = value;
    rememberedKeys.push(key);
  }
  const manualKeys: string[] = [];
  for (const [key, value] of Object.entries(manual)) {
    if (value === null) {
      if (key in base) values[key] = base[key];
      else delete values[key];
      continue;
    }
    values[key] = value;
    if (key !== WORD_LISTS) manualKeys.push(key);
  }
  return { values, manual: manualKeys, remembered: rememberedKeys };
}

/** Lo que vale la pena recordar: lo que no coincide con el ajuste inteligente. */
export function settingsToRemember(
  def: GameDefinition,
  players: number,
  values: GameSettingsValues,
): GameSettingsValues {
  const base = smartBase(def, players);
  const delta: GameSettingsValues = {};
  for (const [key, value] of Object.entries(values)) {
    if (key === WORD_LISTS || value === null || value === undefined) continue;
    if (!(key in base) || base[key] !== value) delta[key] = value;
  }
  return delta;
}
