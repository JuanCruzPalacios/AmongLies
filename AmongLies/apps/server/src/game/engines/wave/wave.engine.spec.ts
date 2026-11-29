import type { Player, WavePlayerView, WaveSettings } from '@amonglies/shared';
import type { EngineCallbacks } from '../../engine.js';
import {
  WAVE_REVEAL_SECONDS,
  WaveEngine,
  pickTarget,
  wavePoints,
} from './wave.engine.js';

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

function setup(overrides: Partial<WaveSettings> = {}) {
  const callbacks: jest.Mocked<EngineCallbacks> = {
    onStateUpdate: jest.fn(),
    onPhaseChange: jest.fn(),
    onRoundStart: jest.fn(),
    onGameEnd: jest.fn(),
  };
  const settings: WaveSettings = {
    rounds: 1,
    clueTimeSeconds: 40,
    guessTimeSeconds: 30,
    psychicsPerRound: 0,
    ...overrides,
  };
  const players = makePlayers(4);
  const engine = new WaveEngine(players, settings, callbacks, 'es');
  const view = (id = 'p1') => engine.getStateForPlayer(id) as WavePlayerView;
  return { engine, players, view };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('wavePoints', () => {
  it('4 puntos a menos de 5, 3 a menos de 10, 2 a menos de 20, si no 0', () => {
    expect(wavePoints(50, 50)).toBe(4);
    expect(wavePoints(54, 50)).toBe(4);
    expect(wavePoints(41, 50)).toBe(3);
    expect(wavePoints(69, 50)).toBe(2);
    expect(wavePoints(70, 50)).toBe(0);
  });

  it('el punto secreto queda entre 5 y 95', () => {
    expect(pickTarget(() => 0)).toBe(5);
    expect(pickTarget(() => 0.9999)).toBe(95);
  });
});

describe('WaveEngine', () => {
  it('sólo el psíquico ve el punto secreto', () => {
    const { engine, players, view } = setup();
    engine.start();
    const psychic = view().psychicId!;
    const other = players.find((p) => p.id !== psychic)!.id;
    expect(view().phase).toBe('clue');
    expect(view(psychic).target).not.toBeNull();
    expect(view(other).target).toBeNull();
    expect(view(other).scale.left).not.toBe('');
  });

  it('la pista no puede tener números; con una pista válida empiezan a marcar', () => {
    const { engine, players, view } = setup();
    engine.start();
    const psychic = view().psychicId!;
    const other = players.find((p) => p.id !== psychic)!.id;
    expect(
      engine.handleAction(other, { type: 'give-clue', payload: 'sopa' }, CTX),
    ).toBeNull();
    expect(view().clue).toBeNull();
    expect(
      engine.handleAction(
        psychic,
        { type: 'give-clue', payload: 'un 80' },
        CTX,
      ),
    ).toBe('word_has_number');
    engine.handleAction(psychic, { type: 'give-clue', payload: 'sopa' }, CTX);
    expect(view(other).phase).toBe('guessing');
    expect(view(other).clue).toBe('sopa');
  });

  it('cuando marcan todos se revela: puntos por distancia y el psíquico suma el promedio', () => {
    const { engine, players, view } = setup();
    engine.start();
    const psychic = view().psychicId!;
    const target = view(psychic).target!;
    engine.handleAction(psychic, { type: 'give-clue', payload: 'sopa' }, CTX);
    const others = players.filter((p) => p.id !== psychic);
    // Uno exacto (4), uno a 7 (3) y uno lejísimos (0): el psíquico suma round(7/3) = 2.
    engine.handleAction(
      others[0].id,
      { type: 'set-guess', payload: target },
      CTX,
    );
    expect(view(others[1].id).guessCount).toBe(1);
    expect(view(others[1].id).reveal).toBeNull();
    engine.handleAction(
      others[1].id,
      { type: 'set-guess', payload: target > 50 ? target - 7 : target + 7 },
      CTX,
    );
    engine.handleAction(
      others[2].id,
      { type: 'set-guess', payload: target > 50 ? 0 : 100 },
      CTX,
    );
    const v = view();
    expect(v.phase).toBe('reveal');
    expect(v.reveal!.target).toBe(target);
    expect(v.reveal!.points).toEqual({
      [others[0].id]: 4,
      [others[1].id]: 3,
      [others[2].id]: 0,
      [psychic]: 2,
    });
  });

  it('el psíquico no marca y nadie puede marcar dos veces', () => {
    const { engine, players, view } = setup();
    engine.start();
    const psychic = view().psychicId!;
    engine.handleAction(psychic, { type: 'give-clue', payload: 'sopa' }, CTX);
    engine.handleAction(psychic, { type: 'set-guess', payload: 10 }, CTX);
    const other = players.find((p) => p.id !== psychic)!.id;
    engine.handleAction(other, { type: 'set-guess', payload: 10 }, CTX);
    engine.handleAction(other, { type: 'set-guess', payload: 90 }, CTX);
    expect(view(other).myGuess).toBe(10);
    expect(view(other).guessCount).toBe(1);
  });

  it('si el psíquico no da la pista a tiempo, su turno se saltea', () => {
    const { engine, view } = setup();
    engine.start();
    const first = view().psychicId;
    jest.advanceTimersByTime(40_000);
    expect(view().phase).toBe('clue');
    expect(view().psychicId).not.toBe(first);
    expect(view().turnNumber).toBe(2);
  });

  it('con 2 psíquicos por ronda (modo aleatorio) la ronda termina después de dos turnos', () => {
    const { engine, view } = setup({ psychicsPerRound: 2 });
    engine.start();
    expect(view().totalTurns).toBe(2);
    for (let i = 0; i < 2; i++) {
      engine.handleAction(
        view().psychicId!,
        { type: 'give-clue', payload: 'sopa' },
        CTX,
      );
      jest.advanceTimersByTime(30_000 + WAVE_REVEAL_SECONDS * 1000);
    }
    expect(view().phase).toBe('round-end');
  });

  it('si se va el psíquico, sigue el próximo', () => {
    const { engine, players, view } = setup();
    engine.start();
    const first = view().psychicId!;
    engine.removePlayer(first);
    const someone = players.find((p) => p.id !== first)!.id;
    expect(view(someone).phase).toBe('clue');
    expect(view(someone).psychicId).not.toBe(first);
    expect(view(someone).totalTurns).toBe(3);
  });
});
