import type {
  ForeheadAnswer,
  ForeheadCard,
  ForeheadPhase,
  ForeheadPlayerView,
  ForeheadQuestion,
  ForeheadReveal,
  ForeheadSettings,
  GameAction,
  Locale,
  Player,
} from '@amonglies/shared';
import { FOREHEAD_CARDS } from '@amonglies/shared';
import type {
  EngineCallbacks,
  GameRegistration,
  GameView,
} from '../../engine.js';
import { PartyCommonView, PartyEngine } from '../party/party.engine.js';
import {
  AGE_MAX,
  AGE_MIN,
  WORD_GUESSES,
  agePoints,
  majority,
  matchesCard,
  validateQuestion,
  wordPoints,
} from './forehead.rules.js';

/** Cuánto tienen los demás para responder cada pregunta. */
export const ANSWER_SECONDS = 15;
/** Cuánto se ve la carta al final de cada turno. */
export const FOREHEAD_REVEAL_SECONDS = 6;

const ANSWERS: ForeheadAnswer[] = ['yes', 'no', 'unknown'];

/**
 * En la frente. Por turnos, un jugador tiene una carta que ven todos menos él:
 * pregunta, los demás responden con botones y arriesga. La carta nunca le
 * llega al que la tiene hasta la revelación.
 */
export class ForeheadEngine extends PartyEngine<
  'forehead',
  ForeheadPhase,
  ForeheadSettings
> {
  private guessers: string[] = [];
  private turnIndex = 0;
  private card: ForeheadCard = { word: '' };
  private age = 0;
  private history: ForeheadQuestion[] = [];
  private currentQuestion: string | null = null;
  private answers: Record<string, ForeheadAnswer> = {};
  private wrongGuesses: string[] = [];
  private reveal: ForeheadReveal | null = null;
  private pointsThisRound: Record<string, number> = {};
  private cardsLeft: ForeheadCard[];

  constructor(
    players: Player[],
    settings: ForeheadSettings,
    callbacks: EngineCallbacks,
    private readonly locale: Locale,
  ) {
    super('forehead', players, settings, callbacks);
    this.cardsLeft = this.shuffle(FOREHEAD_CARDS[locale] ?? FOREHEAD_CARDS.es);
  }

  protected startRound(): void {
    const order = this.shuffle(this.players.map((p) => p.id));
    const limit = this.settings.guessersPerRound;
    this.guessers = limit > 0 ? order.slice(0, limit) : order;
    this.turnIndex = -1;
    this.pointsThisRound = {};
    this.nextTurn();
  }

  protected handleRoundAction(
    playerId: string,
    action: GameAction,
  ): string | null | undefined {
    switch (action.type) {
      case 'ask':
        return this.handleAsk(playerId, action.payload);
      case 'answer':
        return this.handleAnswer(playerId, action.payload);
      case 'guess':
        return this.handleGuess(playerId, action.payload);
    }
    return undefined;
  }

  protected onPlayerRemoved(playerId: string): void {
    delete this.answers[playerId];
    const wasGuesser = this.guesser() === playerId;
    const index = this.guessers.indexOf(playerId);
    if (index !== -1) {
      this.guessers.splice(index, 1);
      if (
        index < this.turnIndex ||
        (index === this.turnIndex && this.phase === 'reveal')
      )
        this.turnIndex--;
    }
    if (wasGuesser && (this.phase === 'asking' || this.phase === 'answering')) {
      this.turnIndex--;
      this.nextTurn();
      return;
    }
    if (this.phase === 'answering' && this.everyoneAnswered())
      this.closeQuestion();
  }

  protected buildView(
    playerId: string,
    common: PartyCommonView<'forehead', ForeheadPhase, ForeheadSettings>,
  ): GameView {
    const inTurn = ['asking', 'answering', 'reveal'].includes(this.phase);
    const guesser = inTurn ? (this.guesser() ?? null) : null;
    const view: ForeheadPlayerView = {
      ...common,
      guesserId: guesser,
      turnNumber: this.turnIndex + 1,
      totalTurns: this.guessers.length,
      card:
        inTurn && (this.phase === 'reveal' || guesser !== playerId)
          ? this.cardText()
          : null,
      history: inTurn ? this.history : [],
      currentQuestion: this.phase === 'answering' ? this.currentQuestion : null,
      myAnswer: this.answers[playerId] ?? null,
      answerCount: Object.keys(this.answers).length,
      questionsLeft: this.settings.questions - this.history.length,
      guessesLeft: this.maxGuesses() - this.wrongGuesses.length,
      wrongGuesses: this.wrongGuesses,
      reveal: this.phase === 'reveal' ? this.reveal : null,
    };
    return view;
  }

  // ─── Turnos ──────────────────────────────────────────────────────────────

  private guesser(): string | undefined {
    return this.guessers[this.turnIndex];
  }

  private maxGuesses(): number {
    return this.settings.mode === 'age' ? 1 : WORD_GUESSES;
  }

  private cardText(): string {
    return this.settings.mode === 'age' ? String(this.age) : this.card.word;
  }

  private nextTurn(): void {
    this.turnIndex++;
    this.history = [];
    this.currentQuestion = null;
    this.answers = {};
    this.wrongGuesses = [];
    this.reveal = null;
    if (!this.guesser()) {
      this.finishRound(this.pointsThisRound);
      return;
    }
    if (this.settings.mode === 'age') {
      this.age = AGE_MIN + Math.floor(Math.random() * (AGE_MAX - AGE_MIN + 1));
    } else {
      if (this.cardsLeft.length === 0)
        this.cardsLeft = this.shuffle(
          FOREHEAD_CARDS[this.locale] ?? FOREHEAD_CARDS.es,
        );
      this.card = this.cardsLeft.pop()!;
    }
    this.toAsking();
  }

  /** Le toca preguntar o arriesgar. Si se le acaba el tiempo, pierde el turno. */
  private toAsking(): void {
    this.setPhase('asking', this.settings.askTimeSeconds, () =>
      this.endTurn(false, null),
    );
  }

  private handleAsk(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'asking' || playerId !== this.guesser()) return null;
    if (this.history.length >= this.settings.questions)
      return 'no_questions_left';
    const text = validateQuestion(raw);
    if (!text) return 'question_invalid';
    this.currentQuestion = text;
    this.answers = {};
    this.setPhase('answering', ANSWER_SECONDS, () => this.closeQuestion());
    return null;
  }

  private handleAnswer(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'answering' || playerId === this.guesser()) return null;
    if (playerId in this.answers) return null;
    if (!ANSWERS.includes(raw as ForeheadAnswer)) return null;
    this.answers[playerId] = raw as ForeheadAnswer;
    if (this.everyoneAnswered()) this.closeQuestion();
    else this.callbacks.onStateUpdate();
    return null;
  }

  private everyoneAnswered(): boolean {
    const guesser = this.guesser();
    return this.players
      .filter((p) => p.id !== guesser)
      .every((p) => p.id in this.answers);
  }

  private closeQuestion(): void {
    this.history.push({
      text: this.currentQuestion ?? '',
      ...majority(Object.values(this.answers)),
    });
    this.currentQuestion = null;
    this.answers = {};
    this.toAsking();
  }

  private handleGuess(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'asking' || playerId !== this.guesser()) return null;
    if (this.settings.mode === 'age') {
      const n =
        typeof raw === 'number'
          ? raw
          : typeof raw === 'string'
            ? Number(raw.trim())
            : NaN;
      if (!Number.isInteger(n) || n < 0 || n > 120) return 'guess_invalid';
      this.endTurn(
        agePoints(n, this.age) > 0,
        String(n),
        agePoints(n, this.age),
      );
      return null;
    }
    if (typeof raw !== 'string' || !raw.trim() || raw.length > 40)
      return 'guess_invalid';
    const guess = raw.trim();
    if (matchesCard(guess, this.card)) {
      this.endTurn(true, guess, wordPoints(this.history.length));
      return null;
    }
    this.wrongGuesses.push(guess);
    if (this.wrongGuesses.length >= WORD_GUESSES) this.endTurn(false, guess);
    else this.toAsking();
    return null;
  }

  /** Termina el turno. Si acertó, los que respondieron también suman uno. */
  private endTurn(
    correct: boolean,
    guess: string | null,
    guesserPoints = 0,
  ): void {
    const guesser = this.guesser()!;
    const points: Record<string, number> = {};
    for (const p of this.players)
      points[p.id] = p.id === guesser ? guesserPoints : correct ? 1 : 0;
    for (const [id, n] of Object.entries(points))
      this.pointsThisRound[id] = (this.pointsThisRound[id] ?? 0) + n;
    this.reveal = { card: this.cardText(), correct, guess, points };
    this.setPhase('reveal', FOREHEAD_REVEAL_SECONDS, () => this.nextTurn());
  }
}

export const FOREHEAD_REGISTRATION: GameRegistration = {
  validateStart() {
    return null;
  },
  create(players, settings, callbacks, _wordLists, context) {
    // Los ajustes ya vienen validados por sanitizeGameSettings.
    return new ForeheadEngine(
      players,
      settings as unknown as ForeheadSettings,
      callbacks,
      context?.locale ?? 'es',
    );
  },
};
