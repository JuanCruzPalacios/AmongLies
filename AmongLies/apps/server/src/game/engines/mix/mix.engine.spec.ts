import type { MixPlayerView, Player } from '@amonglies/shared';
import { GAME_MIX, mixIncludeKey } from '@amonglies/shared';
import type { EngineCallbacks } from '../../engine.js';
import { getGameRegistration } from '../../game.registry.js';
import { getDefaultGameSettings } from '../../settings.js';
import { ROUND_END_SECONDS } from '../party/party.engine.js';
import { GAME_RESULT_SECONDS, INTERMISSION_SECONDS } from './mix.engine.js';

const CTX = { isAdmin: false };

function makePlayers(count: number): Player[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    nickname: `Jugador${i + 1}`,
    avatarId: 'fox',
    locale: 'es',
    isAdmin: i === 0,
    isConnected: true,
    isGuest: true,
  }));
}

/** Sólo los juegos indicados entran en el sorteo. */
function settingsWith(games: number, only: string[]) {
  const settings = getDefaultGameSettings(GAME_MIX, 'es');
  for (const key of Object.keys(settings))
    if (key.startsWith('include_')) settings[key] = false;
  for (const id of only) settings[mixIncludeKey(id)] = true;
  return { ...settings, games };
}

function setup(
  games: number,
  only: string[],
  players = 4,
  extra: Record<string, unknown> = {},
) {
  const callbacks: jest.Mocked<EngineCallbacks> = {
    onStateUpdate: jest.fn(),
    onPhaseChange: jest.fn(),
    onRoundStart: jest.fn(),
    onGameEnd: jest.fn(),
  };
  const registration = getGameRegistration('mix')!;
  const engine = registration.create(
    makePlayers(players),
    { ...settingsWith(games, only), ...extra },
    callbacks,
    [],
    { locale: 'es' },
  );
  const view = (id = 'p1') => engine.getStateForPlayer(id) as MixPlayerView;
  return { engine, callbacks, view, registration };
}

/** Juega una ronda de Ranking secreto sin que nadie escriba: termina sin puntos. */
function finishRankingRound() {
  jest.advanceTimersByTime(45_000); // se acaba el tiempo de escribir
  jest.advanceTimersByTime(ROUND_END_SECONDS * 1000); // pantalla de puntos
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('MixEngine', () => {
  it('sin juegos elegidos no se puede empezar', () => {
    const { registration } = setup(3, ['ranking']);
    expect(
      registration.validateStart(makePlayers(4), settingsWith(3, [])),
    ).toBe('no_games_selected');
    expect(
      registration.validateStart(makePlayers(4), settingsWith(3, ['ranking'])),
    ).toBeNull();
  });

  it('arranca un juego sorteado configurado como una ronda corta', () => {
    const { engine, view } = setup(3, ['ranking']);
    engine.start();
    const v = view();
    expect(v.phase).toBe('playing');
    expect(v.gameNumber).toBe(1);
    expect(v.currentGameId).toBe('ranking');
    expect(v.current?.gameId).toBe('ranking');
    expect((v.current as { totalRounds: number }).totalRounds).toBe(1);
  });

  it('los juegos de impostor se juegan como una partida con tope de 2 rondas', () => {
    const { engine, view } = setup(3, ['impostor']);
    engine.start();
    const current = view().current as {
      totalPartidas: number;
      settings: { maxRoundsPerPartida: number };
    };
    expect(current.totalPartidas).toBe(1);
    expect(current.settings.maxRoundsPerPartida).toBe(2);
  });

  it('Dos verdades en el modo aleatorio: presentan 2', () => {
    const { engine, view } = setup(3, ['truths']);
    engine.start();
    const current = view().current as {
      totalRounds: number;
      settings: { presentersPerRound: number };
    };
    expect(current.totalRounds).toBe(1);
    expect(current.settings.presentersPerRound).toBe(2);
  });

  it('al terminar un juego muestra su pantalla final, después el marcador y sigue con otro', () => {
    const { engine, view, callbacks } = setup(2, ['ranking']);
    engine.start();
    finishRankingRound();
    // Pantalla final del juego sorteado.
    expect(view().phase).toBe('playing');
    expect(view().current?.phase).toBe('game-end');
    jest.advanceTimersByTime(GAME_RESULT_SECONDS * 1000);
    expect(view().phase).toBe('intermission');
    expect(view().current).toBeNull();
    expect(view().lastGamePoints).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 });

    jest.advanceTimersByTime(INTERMISSION_SECONDS * 1000);
    expect(view().phase).toBe('playing');
    expect(view().gameNumber).toBe(2);
    expect(callbacks.onGameEnd).not.toHaveBeenCalled();
  });

  it('si todos tocan "Seguir" en el marcador, no espera el tiempo', () => {
    const { engine, view } = setup(2, ['ranking']);
    engine.start();
    finishRankingRound();
    jest.advanceTimersByTime(GAME_RESULT_SECONDS * 1000);
    for (const id of ['p1', 'p2', 'p3', 'p4'])
      engine.handleAction(id, { type: 'mix-continue' }, CTX);
    expect(view().gameNumber).toBe(2);
  });

  it('después del último juego termina y guarda las estadísticas de cada juego', () => {
    const { engine, view, callbacks } = setup(2, ['ranking', 'impostor']);
    engine.start();
    const first = view().currentGameId;
    // Se fuerza el final del primer juego sin importar cuál salió.
    engine.removePlayer('p4');
    if (first === 'ranking') finishRankingRound();
    else jest.advanceTimersByTime(10 * 60_000);
    jest.advanceTimersByTime(GAME_RESULT_SECONDS * 1000);
    jest.advanceTimersByTime(INTERMISSION_SECONDS * 1000);
    expect(view().currentGameId).not.toBe(first); // no repite el anterior
    jest.advanceTimersByTime(10 * 60_000);
    jest.advanceTimersByTime(GAME_RESULT_SECONDS * 1000);
    jest.advanceTimersByTime(INTERMISSION_SECONDS * 1000);
    expect(view().phase).toBe('game-end');
    expect(callbacks.onGameEnd).toHaveBeenCalledTimes(1);
    const byGame = engine.getStatsByGame!();
    expect(byGame.map((e) => e.gameId).sort()).toEqual(['impostor', 'ranking']);
    expect(engine.getPlayerStats()).toEqual([]);
  });

  it('las acciones del juego llegan al juego en curso y la pausa también', () => {
    const { engine, view } = setup(2, ['ranking']);
    engine.start();
    engine.handleAction('p1', { type: 'submit-word', payload: 'un gato' }, CTX);
    expect((view().current as { myWord: string | null }).myWord).toBe(
      'un gato',
    );
    engine.pause();
    expect(view().paused).toBe(true);
    expect(view().current?.paused).toBe(true);
    jest.advanceTimersByTime(60_000);
    expect(view().current?.phase).toBe('writing');
    engine.resume();
    expect(view().current?.paused).toBe(false);
  });

  it('con 10 jugadores el Impostor se juega con 2 impostores y una ronda más', () => {
    const { engine, view } = setup(3, ['impostor'], 10);
    engine.start();
    const current = view().current as {
      settings: { impostorCount: number; maxRoundsPerPartida: number };
    };
    expect(current.settings.impostorCount).toBe(2);
    expect(current.settings.maxRoundsPerPartida).toBe(3);
  });

  it('los ajustes manuales del admin pisan a los automáticos', () => {
    const { engine, view } = setup(3, ['impostor'], 10, {
      'impostor.impostorCount': 1,
      'impostor.discussionTimeSeconds': 30,
    });
    engine.start();
    const current = view().current as {
      settings: { impostorCount: number; discussionTimeSeconds: number };
    };
    expect(current.settings.impostorCount).toBe(1);
    expect(current.settings.discussionTimeSeconds).toBe(30);
  });

  it('nunca pone más impostores de los que admite la cantidad de jugadores', () => {
    const { engine, view } = setup(3, ['impostor'], 4, {
      'impostor.impostorCount': 5,
    });
    engine.start();
    const current = view().current as { settings: { impostorCount: number } };
    expect(current.settings.impostorCount).toBe(1);
  });

  it('los juegos de palabras usan las listas del idioma de la sala', () => {
    const { engine, view } = setup(3, ['impostor']);
    engine.start();
    const current = view().current as {
      settings: { selectedWordLists: string[] };
    };
    expect(current.settings.selectedWordLists.length).toBeGreaterThan(0);
  });
});
