import type {
  Player,
  RankingPlayerView,
  RankingSettings,
} from '@amonglies/shared';
import { GAME_RANKING } from '@amonglies/shared';
import type { EngineCallbacks } from '../../engine.js';
import { getDefaultGameSettings } from '../../settings.js';
import { ROUND_END_SECONDS } from '../party/party.engine.js';
import { RankingEngine, RANKING_REGISTRATION } from './ranking.engine.js';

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

function setup(overrides: Partial<RankingSettings> = {}, playerCount = 4) {
  const callbacks: jest.Mocked<EngineCallbacks> = {
    onStateUpdate: jest.fn(),
    onPhaseChange: jest.fn(),
    onRoundStart: jest.fn(),
    onGameEnd: jest.fn(),
  };
  const settings: RankingSettings = {
    rounds: 2,
    writeTimeSeconds: 45,
    orderTimeSeconds: 90,
    showAuthors: false,
    ...overrides,
  };
  const players = makePlayers(playerCount);
  const engine = new RankingEngine(players, settings, callbacks, 'es');
  const view = (id: string) =>
    engine.getStateForPlayer(id) as RankingPlayerView;
  return { engine, callbacks, players, view };
}

const WORDS = [
  'una mariposa',
  'el dentista',
  'hablar en público',
  'un tiburón',
];

/** Todos escriben su palabra. */
function writeAll(engine: RankingEngine, players: Player[]) {
  players.forEach((p, i) =>
    engine.handleAction(p.id, { type: 'submit-word', payload: WORDS[i] }, CTX),
  );
}

/** El orden real de las cartas (de menor a mayor número), visto desde el servidor. */
function realOrder(
  view: (id: string) => RankingPlayerView,
  players: Player[],
): string[] {
  const byAuthorNumber = players
    .map((p) => ({ word: view(p.id).myWord!, number: view(p.id).myNumber! }))
    .sort((a, b) => a.number - b.number)
    .map((x) => x.word);
  const cards = view(players[0].id).cards;
  return byAuthorNumber.map((word) => cards.find((c) => c.text === word)!.id);
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('RankingEngine', () => {
  it('arranca en la fase de escritura con un número secreto distinto para cada uno', () => {
    const { engine, players, view } = setup();
    engine.start();
    const numbers = players.map((p) => view(p.id).myNumber);
    expect(view('p1').phase).toBe('writing');
    expect(view('p1').theme.title).not.toBe('');
    expect(new Set(numbers).size).toBe(4);
    expect(numbers.every((n) => n! >= 1 && n! <= 100)).toBe(true);
    expect(view('p1').cards).toEqual([]);
    expect(view('p1').timeLeftMs).toBe(45_000);
  });

  it('rechaza palabras con números o pistas, y no deja cambiar la que ya mandaste', () => {
    const { engine, view } = setup();
    engine.start();
    expect(
      engine.handleAction('p1', { type: 'submit-word', payload: 'un 90' }, CTX),
    ).toBe('word_has_number');
    expect(
      engine.handleAction(
        'p1',
        { type: 'submit-word', payload: 'casi cien' },
        CTX,
      ),
    ).toBe('word_has_number');
    expect(
      engine.handleAction(
        'p1',
        { type: 'submit-word', payload: 'una araña' },
        CTX,
      ),
    ).toBeNull();
    engine.handleAction(
      'p1',
      { type: 'submit-word', payload: 'otra cosa' },
      CTX,
    );
    expect(view('p1').myWord).toBe('una araña');
    expect(view('p1').doneCount).toBe(1);
  });

  it('cuando escriben todos pasa a ordenar: palabras mezcladas y sin autor ni número', () => {
    const { engine, players, view } = setup();
    engine.start();
    writeAll(engine, players);
    const v = view('p2');
    expect(v.phase).toBe('ordering');
    expect(v.cards.map((c) => c.text).sort()).toEqual([...WORDS].sort());
    expect(v.cards.every((c) => c.authorId === null)).toBe(true);
    expect(JSON.stringify(v.cards)).not.toMatch(/number/);
    expect(v.lastResult).toBeNull();
  });

  it('con "mostrar autores" las palabras llevan quién las escribió', () => {
    const { engine, players, view } = setup({ showAuthors: true });
    engine.start();
    writeAll(engine, players);
    expect(view('p1').cards.every((c) => c.authorId !== null)).toBe(true);
  });

  it('rechaza órdenes que no son una permutación de las cartas', () => {
    const { engine, players, view } = setup();
    engine.start();
    writeAll(engine, players);
    const ids = view('p1').cards.map((c) => c.id);
    expect(
      engine.handleAction(
        'p1',
        { type: 'submit-order', payload: ids.slice(1) },
        CTX,
      ),
    ).toBe('invalid_order');
    expect(
      engine.handleAction(
        'p1',
        { type: 'submit-order', payload: [ids[0], ids[0], ids[1], ids[2]] },
        CTX,
      ),
    ).toBe('invalid_order');
    expect(
      engine.handleAction('p1', { type: 'submit-order', payload: 'nope' }, CTX),
    ).toBe('invalid_order');
    expect(
      engine.handleAction('p1', { type: 'submit-order', payload: ids }, CTX),
    ).toBeNull();
  });

  it('orden perfecto de todos: cada uno suma 10 por ordenar y 3 por comunicar', () => {
    const { engine, players, view } = setup();
    engine.start();
    writeAll(engine, players);
    const order = realOrder(view, players);
    players.forEach((p) =>
      engine.handleAction(p.id, { type: 'submit-order', payload: order }, CTX),
    );

    const v = view('p1');
    expect(v.phase).toBe('round-end');
    expect(v.roundPoints).toEqual({ p1: 13, p2: 13, p3: 13, p4: 13 });
    expect(v.scores).toEqual(v.roundPoints);
    expect(v.lastResult!.cards.map((c) => c.id)).toEqual(order);
    expect(v.lastResult!.cards.map((c) => c.number)).toEqual(
      [...v.lastResult!.cards.map((c) => c.number)].sort((a, b) => a - b),
    );
    expect(v.lastResult!.players.p1).toMatchObject({
      orderPoints: 10,
      communicatePoints: 3,
    });
  });

  it('si se acaba el tiempo de ordenar, quien no ordenó no suma por ordenar', () => {
    const { engine, players, view } = setup();
    engine.start();
    writeAll(engine, players);
    const order = realOrder(view, players);
    engine.handleAction('p1', { type: 'submit-order', payload: order }, CTX);
    jest.advanceTimersByTime(90_000);
    const result = view('p1').lastResult!;
    expect(view('p1').phase).toBe('round-end');
    expect(result.players.p1.orderPoints).toBe(10);
    expect(result.players.p2).toMatchObject({ orderPoints: 0, order: null });
  });

  it('si se acaba el tiempo de escribir, ordenan sólo las palabras que llegaron', () => {
    const { engine, view } = setup();
    engine.start();
    engine.handleAction('p1', { type: 'submit-word', payload: 'un gato' }, CTX);
    engine.handleAction('p2', { type: 'submit-word', payload: 'un león' }, CTX);
    jest.advanceTimersByTime(45_000);
    expect(view('p3').phase).toBe('ordering');
    expect(view('p3').cards).toHaveLength(2);
  });

  it('con menos de dos palabras no hay nada que ordenar: la ronda termina sin puntos', () => {
    const { engine, view } = setup();
    engine.start();
    engine.handleAction('p1', { type: 'submit-word', payload: 'un gato' }, CTX);
    jest.advanceTimersByTime(45_000);
    expect(view('p1').phase).toBe('round-end');
    expect(view('p1').roundPoints).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 });
  });

  it('después de la pantalla de puntos sigue otra ronda con tema nuevo, y al final termina el juego', () => {
    const { engine, players, view, callbacks } = setup({ rounds: 2 });
    engine.start();
    const firstTheme = view('p1').theme.title;
    writeAll(engine, players);
    jest.advanceTimersByTime(90_000);
    jest.advanceTimersByTime(ROUND_END_SECONDS * 1000);
    expect(view('p1').round).toBe(2);
    expect(view('p1').phase).toBe('writing');
    expect(view('p1').theme.title).not.toBe(firstTheme);
    expect(callbacks.onRoundStart).toHaveBeenLastCalledWith({
      partida: 0,
      ronda: 2,
    });

    writeAll(engine, players);
    jest.advanceTimersByTime(90_000);
    players.forEach((p) =>
      engine.handleAction(p.id, { type: 'continue' }, CTX),
    );
    expect(view('p1').phase).toBe('game-end');
    expect(callbacks.onGameEnd).toHaveBeenCalledTimes(1);
  });

  it('en pausa los timers no avanzan', () => {
    const { engine, view } = setup();
    engine.start();
    engine.pause();
    jest.advanceTimersByTime(60_000);
    expect(view('p1').phase).toBe('writing');
    expect(
      engine.handleAction(
        'p1',
        { type: 'submit-word', payload: 'un gato' },
        CTX,
      ),
    ).toBe('game_paused');
    engine.resume();
    jest.advanceTimersByTime(45_000);
    expect(view('p1').phase).not.toBe('writing');
  });

  it('si alguien se va mientras ordenan, su palabra sale y si los demás ya ordenaron se revela', () => {
    const { engine, players, view } = setup();
    engine.start();
    writeAll(engine, players);
    const ids = view('p1')
      .cards.filter((c) => c.text !== WORDS[3])
      .map((c) => c.id);
    for (const p of players.slice(0, 3)) {
      const all = view(p.id).cards.map((c) => c.id);
      engine.handleAction(p.id, { type: 'submit-order', payload: all }, CTX);
    }
    engine.removePlayer('p4');
    const v = view('p1');
    expect(v.phase).toBe('round-end');
    expect(v.lastResult!.cards.map((c) => c.id).sort()).toEqual(
      [...ids].sort(),
    );
    expect(v.lastResult!.players.p4).toBeUndefined();
  });

  it('las estadísticas cuentan rondas jugadas y puntos', () => {
    const { engine, players, view } = setup({ rounds: 1 });
    engine.start();
    writeAll(engine, players);
    const order = realOrder(view, players);
    players.forEach((p) =>
      engine.handleAction(p.id, { type: 'submit-order', payload: order }, CTX),
    );
    expect(engine.getPlayerStats()[0]).toMatchObject({
      playerId: 'p1',
      partidasPlayed: 1,
      points: 13,
      partidasAsImpostor: 0,
    });
  });

  it('los ajustes por defecto de la definición crean un juego válido', () => {
    const callbacks = {
      onStateUpdate: jest.fn(),
      onPhaseChange: jest.fn(),
      onRoundStart: jest.fn(),
      onGameEnd: jest.fn(),
    };
    const settings = getDefaultGameSettings(GAME_RANKING, 'en');
    expect(
      RANKING_REGISTRATION.validateStart(makePlayers(4), settings),
    ).toBeNull();
    const engine = RANKING_REGISTRATION.create(
      makePlayers(4),
      settings,
      callbacks,
      [],
      { locale: 'en' },
    );
    engine.start();
    const v = engine.getStateForPlayer('p1') as RankingPlayerView;
    expect(v.totalRounds).toBe(3);
    expect(v.theme.low).not.toBe('');
  });
});
