import type {
  ForeheadPlayerView,
  ForeheadSettings,
  Player,
} from '@amonglies/shared';
import type { EngineCallbacks } from '../../engine.js';
import {
  ANSWER_SECONDS,
  FOREHEAD_REVEAL_SECONDS,
  ForeheadEngine,
} from './forehead.engine.js';
import {
  agePoints,
  majority,
  matchesCard,
  normalizeGuess,
  wordPoints,
} from './forehead.rules.js';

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

function setup(overrides: Partial<ForeheadSettings> = {}) {
  const callbacks: jest.Mocked<EngineCallbacks> = {
    onStateUpdate: jest.fn(),
    onPhaseChange: jest.fn(),
    onRoundStart: jest.fn(),
    onGameEnd: jest.fn(),
  };
  const settings: ForeheadSettings = {
    rounds: 1,
    mode: 'word',
    questions: 8,
    askTimeSeconds: 40,
    guessersPerRound: 0,
    ...overrides,
  };
  const players = makePlayers(4);
  const engine = new ForeheadEngine(players, settings, callbacks, 'es');
  const view = (id = 'p1') =>
    engine.getStateForPlayer(id) as ForeheadPlayerView;
  const act = (id: string, type: string, payload?: unknown) =>
    engine.handleAction(id, { type, payload }, CTX);
  engine.start();
  const guesser = view().guesserId!;
  const others = players.filter((p) => p.id !== guesser).map((p) => p.id);
  return { engine, view, act, guesser, others };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('reglas de En la frente', () => {
  it('normaliza tildes, mayúsculas, signos y artículos', () => {
    expect(normalizeGuess('¡El Pingüino!')).toBe('pinguino');
    expect(normalizeGuess('a Toothbrush')).toBe('toothbrush');
  });

  it('acepta sinónimos, plurales y un error de tipeo en palabras largas', () => {
    const card = { word: 'Anteojos', aliases: ['lentes', 'gafas'] };
    expect(matchesCard('los lentes', card)).toBe(true);
    expect(matchesCard('anteojo', card)).toBe(true);
    expect(matchesCard('antejos', card)).toBe(true);
    expect(matchesCard('reloj', card)).toBe(false);
    expect(matchesCard('sl', { word: 'Sol' })).toBe(false);
  });

  it('la mayoría decide; empate = no se sabe', () => {
    expect(majority(['yes', 'yes', 'no']).answer).toBe('yes');
    expect(majority(['yes', 'no', 'unknown']).answer).toBe('unknown');
    expect(majority([]).answer).toBe('unknown');
  });

  it('puntos: más por adivinar con pocas preguntas; la edad según la distancia', () => {
    expect(wordPoints(0)).toBe(6);
    expect(wordPoints(5)).toBe(4);
    expect(wordPoints(20)).toBe(2);
    expect([
      agePoints(30, 30),
      agePoints(35, 30),
      agePoints(20, 30),
      agePoints(19, 30),
    ]).toEqual([3, 2, 1, 0]);
  });
});

describe('ForeheadEngine', () => {
  it('todos ven la carta menos el que la tiene', () => {
    const { view, guesser, others } = setup();
    expect(view(guesser).phase).toBe('asking');
    expect(view(guesser).card).toBeNull();
    expect(view(others[0]).card).not.toBeNull();
  });

  it('pregunta, los demás responden y queda la respuesta de la mayoría', () => {
    const { view, act, guesser, others } = setup();
    expect(act(others[0], 'ask', '¿Soy un animal?')).toBeNull();
    expect(view().phase).toBe('asking');
    expect(act(guesser, 'ask', 'no')).toBe('question_invalid');
    act(guesser, 'ask', '¿Soy un animal?');
    expect(view(others[0]).currentQuestion).toBe('¿Soy un animal?');
    act(guesser, 'answer', 'yes'); // el que pregunta no responde
    act(others[0], 'answer', 'yes');
    act(others[0], 'answer', 'no'); // no se puede cambiar
    act(others[1], 'answer', 'yes');
    act(others[2], 'answer', 'no');
    const v = view(guesser);
    expect(v.phase).toBe('asking');
    expect(v.history).toEqual([
      { text: '¿Soy un animal?', answer: 'yes', yes: 2, no: 1 },
    ]);
    expect(v.questionsLeft).toBe(7);
  });

  it('si no responden a tiempo, cuenta lo que haya', () => {
    const { view, act, guesser, others } = setup();
    act(guesser, 'ask', '¿Soy comida?');
    act(others[0], 'answer', 'no');
    jest.advanceTimersByTime(ANSWER_SECONDS * 1000);
    expect(view().history[0].answer).toBe('no');
  });

  it('acertar la palabra da puntos al que la tenía y uno a cada uno que respondió', () => {
    const { view, act, guesser, others } = setup();
    const card = view(others[0]).card!;
    act(guesser, 'guess', 'cualquiera');
    expect(view().wrongGuesses).toEqual(['cualquiera']);
    expect(view().guessesLeft).toBe(2);
    act(guesser, 'guess', card.toUpperCase());
    const v = view();
    expect(v.phase).toBe('reveal');
    expect(v.reveal).toMatchObject({ card, correct: true });
    expect(v.reveal!.points[guesser]).toBe(6);
    expect(v.reveal!.points[others[0]]).toBe(1);
  });

  it('con tres intentos fallidos pierde el turno', () => {
    const { view, act, guesser } = setup();
    for (const g of ['xxxxxx', 'yyyyyy', 'zzzzzz']) act(guesser, 'guess', g);
    expect(view().phase).toBe('reveal');
    expect(view().reveal!.correct).toBe(false);
    expect(Object.values(view().reveal!.points).every((n) => n === 0)).toBe(
      true,
    );
  });

  it('no puede preguntar más de lo permitido, pero sí arriesgar', () => {
    const { view, act, guesser } = setup({ questions: 3 });
    for (let i = 0; i < 3; i++) {
      act(guesser, 'ask', `Pregunta ${i}`);
      jest.advanceTimersByTime(ANSWER_SECONDS * 1000);
    }
    expect(view().questionsLeft).toBe(0);
    expect(act(guesser, 'ask', 'Una más')).toBe('no_questions_left');
    act(guesser, 'guess', 'algo');
    expect(view().wrongGuesses).toEqual(['algo']);
  });

  it('modo edad: la carta es una edad y se adivina con un número', () => {
    const { view, act, guesser, others } = setup({ mode: 'age' });
    const age = Number(view(others[0]).card);
    expect(age).toBeGreaterThanOrEqual(5);
    expect(age).toBeLessThanOrEqual(90);
    expect(view().guessesLeft).toBe(1);
    expect(act(guesser, 'guess', 'mucho')).toBe('guess_invalid');
    act(guesser, 'guess', age + 3);
    expect(view().reveal).toMatchObject({
      card: String(age),
      correct: true,
      guess: String(age + 3),
    });
    expect(view().reveal!.points[guesser]).toBe(2);
  });

  it('si se le acaba el tiempo para preguntar, pierde el turno y sigue el próximo', () => {
    const { view, guesser } = setup();
    jest.advanceTimersByTime(40_000);
    expect(view().phase).toBe('reveal');
    jest.advanceTimersByTime(FOREHEAD_REVEAL_SECONDS * 1000);
    expect(view().turnNumber).toBe(2);
    expect(view().guesserId).not.toBe(guesser);
  });

  it('con 2 por ronda (modo aleatorio) termina tras dos turnos', () => {
    const { view, act } = setup({ guessersPerRound: 2 });
    expect(view().totalTurns).toBe(2);
    for (let i = 0; i < 2; i++) {
      for (const g of ['xxxxxx', 'yyyyyy', 'zzzzzz'])
        act(view().guesserId!, 'guess', g);
      jest.advanceTimersByTime(FOREHEAD_REVEAL_SECONDS * 1000);
    }
    expect(view().phase).toBe('round-end');
  });

  it('si se va el que tiene la carta, sigue el próximo', () => {
    const { engine, view, guesser, others } = setup();
    engine.removePlayer(guesser);
    expect(view(others[0]).phase).toBe('asking');
    expect(view(others[0]).guesserId).not.toBe(guesser);
    expect(view(others[0]).totalTurns).toBe(3);
  });
});
