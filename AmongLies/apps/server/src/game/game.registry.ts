import type { GameId } from '@amonglies/shared';
import type { GameRegistration } from './engine.js';
import { IMPOSTOR_REGISTRATION } from './engines/impostor/impostor.engine.js';
import { TIME_REGISTRATION } from './engines/time/time.engine.js';
import { DRAWING_REGISTRATION } from './engines/drawing/drawing.engine.js';
import { RANKING_REGISTRATION } from './engines/ranking/ranking.engine.js';
import { TRUTHS_REGISTRATION } from './engines/truths/truths.engine.js';
import { FOREHEAD_REGISTRATION } from './engines/forehead/forehead.engine.js';
import { WAVE_REGISTRATION } from './engines/wave/wave.engine.js';
import { createMixRegistration } from './engines/mix/mix.engine.js';

/** Para agregar un juego: definirlo en @amonglies/shared y registrarlo acá. */
const GAME_REGISTRY: Partial<Record<GameId, GameRegistration>> = {
  impostor: IMPOSTOR_REGISTRATION,
  time: TIME_REGISTRATION,
  drawing: DRAWING_REGISTRATION,
  ranking: RANKING_REGISTRATION,
  truths: TRUTHS_REGISTRATION,
  wave: WAVE_REGISTRATION,
  forehead: FOREHEAD_REGISTRATION,
  mix: createMixRegistration((id) => getGameRegistration(id)),
};

export function getGameRegistration(
  gameId: GameId,
): GameRegistration | undefined {
  return GAME_REGISTRY[gameId];
}
