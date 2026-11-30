import type { GameDefinition, GameId, GameSettingsValues } from '../types/game';
import { MIX_GAMES } from '../constants/games';
import { maxImpostorsFor, recommendedImpostors } from '../utils/impostors';

/**
 * Ajuste inteligente del modo aleatorio. Cada juego se juega como una ronda
 * corta y sus ajustes se calculan según cuántos jugadores hay (más impostores,
 * más tiempo de discusión, etc.). El admin puede pisar cualquier ajuste de un
 * juego: se guarda en los ajustes del modo aleatorio como `<juego>.<ajuste>`.
 */

/** Ajustes que el modo aleatorio fija siempre: se juega una partida o una ronda. */
export const MIX_LOCKED_KEYS = ['partidas', 'rounds'];

/** Lo más importante de cada juego, para el resumen de una línea. */
export const MIX_HIGHLIGHTS: Partial<Record<GameId, string[]>> = {
  impostor: ['impostorCount', 'maxRoundsPerPartida', 'discussionTimeSeconds'],
  time: ['impostorCount', 'maxRoundsPerPartida', 'discussionTimeSeconds'],
  drawing: ['impostorCount', 'maxRoundsPerPartida', 'turnsPerRound'],
  ranking: ['writeTimeSeconds', 'orderTimeSeconds'],
  truths: ['presentersPerRound', 'questionTimeSeconds'],
  wave: ['psychicsPerRound', 'guessTimeSeconds'],
  forehead: ['guessersPerRound', 'questions', 'mode'],
};

/** Clave de un ajuste manual de un juego dentro del modo aleatorio. */
export function mixOverrideKey(gameId: GameId, key: string): string {
  return `${gameId}.${key}`;
}

/** Separa `impostor.impostorCount` en juego y ajuste (si es un ajuste editable). */
export function parseMixOverrideKey(
  raw: string,
): { game: GameDefinition; key: string } | null {
  const dot = raw.indexOf('.');
  if (dot <= 0) return null;
  const game = MIX_GAMES.find((g) => g.id === raw.slice(0, dot));
  const key = raw.slice(dot + 1);
  if (!game || MIX_LOCKED_KEYS.includes(key)) return null;
  if (!game.settingsSchema.some((s) => s.key === key)) return null;
  return { game, key };
}

export function schemaDefaults(def: GameDefinition): GameSettingsValues {
  const values: GameSettingsValues = {};
  for (const schema of def.settingsSchema) values[schema.key] = schema.default;
  return values;
}

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(n)));

/**
 * Los ajustes automáticos de un juego para el modo aleatorio con `players`
 * jugadores. Todos quedan dentro del rango de su schema.
 */
export function autoMixSettings(
  def: GameDefinition,
  players: number,
): GameSettingsValues {
  const n = Math.max(players, def.minPlayers);
  const base = schemaDefaults(def);

  if (def.kind === 'deduction') {
    const impostors = recommendedImpostors(n);
    Object.assign(base, {
      partidas: 1,
      impostorCount: impostors,
      // Una ronda para cada impostor y una más para equivocarse.
      maxRoundsPerPartida: impostors + 1,
      discussionTimeSeconds: clamp(40 + 6 * n, 45, 150),
      votingTimeSeconds: clamp(15 + 2 * n, 20, 60),
    });
    if (def.id === 'impostor') Object.assign(base, { turnTimeSeconds: 25, wordRevealTimeSeconds: 8 });
    if (def.id === 'time') Object.assign(base, { maxTurnSeconds: 25, roleRevealTimeSeconds: 6 });
    // En grupos chicos el dibujo queda pobre con una sola pasada.
    if (def.id === 'drawing')
      Object.assign(base, { turnsPerRound: n <= 5 ? 2 : 1, turnTimeSeconds: 25, wordRevealTimeSeconds: 6 });
  } else {
    base.rounds = 1;
    switch (def.id) {
      case 'ranking':
        // Más palabras para ordenar, más tiempo.
        Object.assign(base, { writeTimeSeconds: 40, orderTimeSeconds: clamp(40 + 8 * n, 60, 180) });
        break;
      case 'truths':
        Object.assign(base, {
          writeTimeSeconds: 75,
          questionTimeSeconds: 30,
          voteTimeSeconds: clamp(12 + n, 15, 30),
          presentersPerRound: n >= 8 ? 3 : 2,
        });
        break;
      case 'wave':
        Object.assign(base, { clueTimeSeconds: 35, guessTimeSeconds: 25, psychicsPerRound: n >= 8 ? 3 : 2 });
        break;
      case 'forehead':
        Object.assign(base, { questions: 5, askTimeSeconds: 30, guessersPerRound: n >= 8 ? 3 : 2 });
        break;
    }
  }
  // Por las dudas, todo dentro del rango del schema.
  for (const schema of def.settingsSchema) {
    const v = base[schema.key];
    if (schema.type === 'number' && typeof v === 'number')
      base[schema.key] = clamp(v, schema.min ?? -Infinity, schema.max ?? Infinity);
  }
  return base;
}

/** Los ajustes manuales de un juego guardados en los ajustes del modo aleatorio. */
export function mixManualSettings(
  gameId: GameId,
  mixSettings: GameSettingsValues,
): GameSettingsValues {
  const manual: GameSettingsValues = {};
  const prefix = `${gameId}.`;
  for (const [raw, value] of Object.entries(mixSettings)) {
    if (!raw.startsWith(prefix) || value === undefined || value === null) continue;
    const parsed = parseMixOverrideKey(raw);
    if (parsed) manual[parsed.key] = value;
  }
  return manual;
}

/**
 * Los ajustes con los que se juega un juego dentro del modo aleatorio:
 * los automáticos para `players` jugadores, con los manuales encima.
 * Los impostores nunca pasan el máximo para esa cantidad de jugadores.
 */
export function resolveMixGameSettings(
  def: GameDefinition,
  mixSettings: GameSettingsValues,
  players: number,
): GameSettingsValues {
  const settings = { ...autoMixSettings(def, players), ...mixManualSettings(def.id, mixSettings) };
  if (typeof settings.impostorCount === 'number')
    settings.impostorCount = Math.max(1, Math.min(settings.impostorCount, maxImpostorsFor(players)));
  return settings;
}
