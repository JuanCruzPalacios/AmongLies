import type {
  Player,
  TruthsPlayerView,
  TruthsSettings,
} from '@amonglies/shared';
import type { EngineCallbacks } from '../../engine.js';
import { ROUND_END_SECONDS } from '../party/party.engine.js';
import { REVEAL_SECONDS, TruthsEngine } from './truths.engine.js';
import { scorePresentation, validateStatements } from './truths.rules.js';

const CTX = { isAdmin: false };
const OK = {
  statements: ['Tengo un perro', 'Viví en Japón', 'Toco la guitarra'],
  lieIndex: 1,
};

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

function setup(overrides: Partial<TruthsSettings> = {}, count = 4) {
  const callbacks: jest.Mocked<EngineCallbacks> = {
    onStateUpdate: jest.fn(),
    onPhaseChange: jest.fn(),
    onRoundStart: jest.fn(),
    onGameEnd: jest.fn(),
  };
  const settings: TruthsSettings = {
    rounds: 1,
    writeTimeSeconds: 90,
    questionTimeSeconds: 45,
    voteTimeSeconds: 20,
    presentersPerRound: 0,
    ...overrides,
  };
  const players = makePlayers(count);
  const engine = new TruthsEngine(players, settings, callbacks);
  const view = (id = 'p1') => engine.getStateForPlayer(id) as TruthsPlayerView;
  return { engine, players, view, callbacks };
}

function writeAll(engine: TruthsEngine, players: Player[]) {
  for (const p of players)
    engine.handleAction(p.id, { type: 'submit-statements', payload: OK }, CTX);
}

/** Todos votan la mentira del que presenta (o `wrong` para votar mal). */
function voteAll(
  engine: TruthsEngine,
  view: (id?: string) => TruthsPlayerView,
  players: Player[],
  wrong = false,
) {
  const presenter = view().presenterId!;
  const lie = view(presenter).statements.indexOf(OK.statements[OK.lieIndex]);
  for (const p of players)
    if (p.id !== presenter)
      engine.handleAction(
        p.id,
        { type: 'vote', payload: wrong ? (lie + 1) % 3 : lie },
        CTX,
      );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('validateStatements', () => {
  it('acepta tres frases y una mentira, y censura insultos', () => {
    const r = validateStatements({
      statements: ['  Tengo  un perro ', 'Soy re pelotudo', 'Toco la guitarra'],
      lieIndex: 2,
    });
    expect(r).toEqual({
      ok: true,
      statements: ['Tengo un perro', 'Soy re ********', 'Toco la guitarra'],
      lieIndex: 2,
    });
  });

  it('rechaza menos de tres frases, frases cortas o largas y mentiras fuera de rango', () => {
    expect(validateStatements({ statements: ['a', 'b'], lieIndex: 0 }).ok).toBe(
      false,
    );
    expect(
      validateStatements({
        ...OK,
        statements: ['hola', ...OK.statements.slice(1)],
      }).ok,
    ).toBe(false);
    expect(
      validateStatements({
        ...OK,
        statements: ['x'.repeat(121), ...OK.statements.slice(1)],
      }).ok,
    ).toBe(false);
    expect(validateStatements({ ...OK, lieIndex: 3 }).ok).toBe(false);
    expect(validateStatements('nope').ok).toBe(false);
  });
});

describe('scorePresentation', () => {
  it('+1 a quien adivina; el autor suma 1 por cada uno que no la adivinó', () => {
    expect(
      scorePresentation('a', 1, { b: 1, c: 0 }, ['a', 'b', 'c', 'd']),
    ).toEqual({ a: 2, b: 1, c: 0, d: 0 });
  });

  it('si no la adivina nadie, el autor gana un bonus', () => {
    expect(
      scorePresentation('a', 1, { b: 0, c: 2, d: 0 }, ['a', 'b', 'c', 'd']),
    ).toEqual({ a: 5, b: 0, c: 0, d: 0 });
  });
});

describe('TruthsEngine', () => {
  it('cuando escriben todos empieza el interrogatorio del primero, con las frases mezcladas', () => {
    const { engine, players, view } = setup();
    engine.start();
    expect(view().phase).toBe('writing');
    writeAll(engine, players);
    const v = view();
    expect(v.phase).toBe('questioning');
    expect(v.presenterId).not.toBeNull();
    expect([...v.statements].sort()).toEqual([...OK.statements].sort());
    expect(v.totalPresentations).toBe(4);
    expect(v.reveal).toBeNull();
    expect(JSON.stringify(v)).not.toMatch(/"lieIndex":1,"votes"/);
  });

  it('el que presenta puede pasar a la votación antes de tiempo, y no puede votar', () => {
    const { engine, players, view } = setup();
    engine.start();
    writeAll(engine, players);
    const presenter = view().presenterId!;
    const other = players.find((p) => p.id !== presenter)!.id;
    engine.handleAction(other, { type: 'end-questions' }, CTX);
    expect(view().phase).toBe('questioning');
    engine.handleAction(presenter, { type: 'end-questions' }, CTX);
    expect(view().phase).toBe('voting');
    engine.handleAction(presenter, { type: 'vote', payload: 0 }, CTX);
    expect(view().voteCount).toBe(0);
  });

  it('cuando votan todos se revela la mentira y los puntos', () => {
    const { engine, players, view } = setup({ questionTimeSeconds: 0 });
    engine.start();
    writeAll(engine, players);
    expect(view().phase).toBe('voting');
    const presenter = view().presenterId!;
    voteAll(engine, view, players);
    const v = view();
    expect(v.phase).toBe('reveal');
    expect(v.statements[v.reveal!.lieIndex]).toBe(OK.statements[OK.lieIndex]);
    expect(v.reveal!.points[presenter]).toBe(0);
    expect(Object.values(v.reveal!.votes)).toHaveLength(3);
  });

  it('presentan todos de a uno y al final la ronda suma los puntos de cada uno', () => {
    const { engine, players, view } = setup({ questionTimeSeconds: 0 });
    engine.start();
    writeAll(engine, players);
    for (let i = 0; i < 4; i++) {
      voteAll(engine, view, players, true); // nadie adivina: el autor suma 3 + 2
      jest.advanceTimersByTime(REVEAL_SECONDS * 1000);
    }
    const v = view();
    expect(v.phase).toBe('round-end');
    expect(v.roundPoints).toEqual({ p1: 5, p2: 5, p3: 5, p4: 5 });
  });

  it('con "presentan por ronda" = 2 sólo presentan dos (como en el modo aleatorio)', () => {
    const { engine, players, view } = setup({
      questionTimeSeconds: 0,
      presentersPerRound: 2,
    });
    engine.start();
    writeAll(engine, players);
    expect(view().totalPresentations).toBe(2);
    jest.advanceTimersByTime(20_000 + REVEAL_SECONDS * 1000);
    jest.advanceTimersByTime(20_000 + REVEAL_SECONDS * 1000);
    expect(view().phase).toBe('round-end');
  });

  it('quien no escribe a tiempo no presenta; si no escribe nadie, la ronda termina sin puntos', () => {
    const a = setup({ questionTimeSeconds: 0 });
    a.engine.start();
    a.engine.handleAction(
      'p1',
      { type: 'submit-statements', payload: OK },
      CTX,
    );
    jest.advanceTimersByTime(90_000);
    expect(a.view().presenterId).toBe('p1');
    expect(a.view().totalPresentations).toBe(1);

    const b = setup();
    b.engine.start();
    jest.advanceTimersByTime(90_000);
    expect(b.view().phase).toBe('round-end');
  });

  it('si se va el que presenta, sigue el próximo sin saltearse a nadie', () => {
    const { engine, players, view } = setup({ questionTimeSeconds: 0 });
    engine.start();
    writeAll(engine, players);
    const first = view().presenterId!;
    engine.removePlayer(first);
    const v = view(players.find((p) => p.id !== first)!.id);
    expect(v.phase).toBe('voting');
    expect(v.presenterId).not.toBe(first);
    expect(v.totalPresentations).toBe(3);
    expect(v.presentationNumber).toBe(1);
  });

  it('después de la última ronda termina el juego', () => {
    const { engine, view, callbacks } = setup();
    engine.start();
    jest.advanceTimersByTime(90_000);
    jest.advanceTimersByTime(ROUND_END_SECONDS * 1000);
    expect(view().phase).toBe('game-end');
    expect(callbacks.onGameEnd).toHaveBeenCalled();
  });
});
