import type {
  GameAction,
  Player,
  TruthsPhase,
  TruthsPlayerView,
  TruthsReveal,
  TruthsSettings,
} from '@amonglies/shared';
import type {
  EngineCallbacks,
  GameRegistration,
  GameView,
} from '../../engine.js';
import { PartyCommonView, PartyEngine } from '../party/party.engine.js';
import { scorePresentation, validateStatements } from './truths.rules.js';

/** Cuánto se ve la revelación de cada presentación. */
export const REVEAL_SECONDS = 8;

interface Entry {
  statements: string[];
  lieIndex: number;
}

/**
 * Dos verdades y una mentira. Todos escriben sus tres frases a la vez; después
 * presentan de a uno: interrogatorio por el chat (opcional), votación y
 * revelación. La mentira nunca sale del servidor antes de la revelación.
 */
export class TruthsEngine extends PartyEngine<
  'truths',
  TruthsPhase,
  TruthsSettings
> {
  private entries = new Map<string, Entry>();
  private presenters: string[] = [];
  private presentationIndex = 0;
  /** Las frases del que presenta, mezcladas, y dónde quedó la mentira. */
  private shown: string[] = [];
  private shownLieIndex = 0;
  private votes: Record<string, number> = {};
  private reveal: TruthsReveal | null = null;
  private pointsThisRound: Record<string, number> = {};

  constructor(
    players: Player[],
    settings: TruthsSettings,
    callbacks: EngineCallbacks,
  ) {
    super('truths', players, settings, callbacks);
  }

  protected startRound(): void {
    this.entries.clear();
    this.presenters = [];
    this.presentationIndex = 0;
    this.pointsThisRound = {};
    this.resetPresentation();
    this.setPhase('writing', this.settings.writeTimeSeconds, () =>
      this.startPresentations(),
    );
  }

  protected handleRoundAction(
    playerId: string,
    action: GameAction,
  ): string | null | undefined {
    switch (action.type) {
      case 'submit-statements':
        return this.handleStatements(playerId, action.payload);
      case 'vote':
        return this.handleVote(playerId, action.payload);
      case 'end-questions':
        if (
          this.phase === 'questioning' &&
          playerId === this.currentPresenter()
        )
          this.startVoting();
        return null;
    }
    return undefined;
  }

  protected onPlayerRemoved(playerId: string): void {
    this.entries.delete(playerId);
    delete this.votes[playerId];
    const wasPresenting = this.currentPresenter() === playerId;
    const index = this.presenters.indexOf(playerId);
    if (index !== -1) {
      this.presenters.splice(index, 1);
      // Al sacarlo de la lista, los siguientes se corren un lugar.
      if (
        index < this.presentationIndex ||
        (index === this.presentationIndex && this.phase === 'reveal')
      )
        this.presentationIndex--;
    }
    if (this.phase === 'writing') {
      if (this.entries.size >= this.players.length) this.startPresentations();
      return;
    }
    if (
      wasPresenting &&
      (this.phase === 'questioning' || this.phase === 'voting')
    ) {
      // Se fue el que presentaba: su presentación no cuenta.
      this.presentationIndex--;
      this.presentNext();
      return;
    }
    if (this.phase === 'voting' && this.everyoneVoted()) this.showReveal();
  }

  protected buildView(
    playerId: string,
    common: PartyCommonView<'truths', TruthsPhase, TruthsSettings>,
  ): GameView {
    const mine = this.entries.get(playerId);
    const presenting = ['questioning', 'voting', 'reveal'].includes(this.phase);
    const view: TruthsPlayerView = {
      ...common,
      myStatements: mine
        ? { statements: mine.statements, lieIndex: mine.lieIndex }
        : null,
      submittedCount: this.entries.size,
      presenterId: presenting ? (this.currentPresenter() ?? null) : null,
      presentationNumber: this.presentationIndex + 1,
      totalPresentations: this.presenters.length,
      statements: presenting ? this.shown : [],
      myVote: this.votes[playerId] ?? null,
      voteCount: Object.keys(this.votes).length,
      reveal: this.phase === 'reveal' ? this.reveal : null,
    };
    return view;
  }

  // ─── Fases ───────────────────────────────────────────────────────────────

  private currentPresenter(): string | undefined {
    return this.presenters[this.presentationIndex];
  }

  private handleStatements(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'writing' || this.entries.has(playerId)) return null;
    const result = validateStatements(raw);
    if (!result.ok) return 'statements_invalid';
    this.entries.set(playerId, {
      statements: result.statements,
      lieIndex: result.lieIndex,
    });
    if (this.entries.size >= this.players.length) this.startPresentations();
    else this.callbacks.onStateUpdate();
    return null;
  }

  private handleVote(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'voting') return null;
    if (playerId === this.currentPresenter() || playerId in this.votes)
      return null;
    if (typeof raw !== 'number' || ![0, 1, 2].includes(raw)) return null;
    this.votes[playerId] = raw;
    if (this.everyoneVoted()) this.showReveal();
    else this.callbacks.onStateUpdate();
    return null;
  }

  private everyoneVoted(): boolean {
    const presenter = this.currentPresenter();
    return this.players
      .filter((p) => p.id !== presenter)
      .every((p) => p.id in this.votes);
  }

  private startPresentations(): void {
    const ready = this.shuffle(
      this.players.map((p) => p.id).filter((id) => this.entries.has(id)),
    );
    const limit = this.settings.presentersPerRound;
    this.presenters = limit > 0 ? ready.slice(0, limit) : ready;
    this.presentationIndex = -1;
    this.presentNext();
  }

  private resetPresentation(): void {
    this.shown = [];
    this.shownLieIndex = 0;
    this.votes = {};
    this.reveal = null;
  }

  private presentNext(): void {
    this.presentationIndex++;
    this.resetPresentation();
    const presenter = this.currentPresenter();
    if (!presenter) {
      this.finishRound(this.pointsThisRound);
      return;
    }
    const entry = this.entries.get(presenter)!;
    const order = this.shuffle([0, 1, 2]);
    this.shown = order.map((i) => entry.statements[i]);
    this.shownLieIndex = order.indexOf(entry.lieIndex);
    if (this.settings.questionTimeSeconds > 0) {
      this.setPhase('questioning', this.settings.questionTimeSeconds, () =>
        this.startVoting(),
      );
    } else {
      this.startVoting();
    }
  }

  private startVoting(): void {
    this.setPhase('voting', this.settings.voteTimeSeconds, () =>
      this.showReveal(),
    );
  }

  private showReveal(): void {
    const presenter = this.currentPresenter()!;
    const points = scorePresentation(
      presenter,
      this.shownLieIndex,
      this.votes,
      this.players.map((p) => p.id),
    );
    for (const [id, n] of Object.entries(points))
      this.pointsThisRound[id] = (this.pointsThisRound[id] ?? 0) + n;
    this.reveal = {
      lieIndex: this.shownLieIndex,
      votes: { ...this.votes },
      points,
    };
    this.setPhase('reveal', REVEAL_SECONDS, () => this.presentNext());
  }
}

export const TRUTHS_REGISTRATION: GameRegistration = {
  validateStart() {
    return null;
  },
  create(players, settings, callbacks) {
    // Los ajustes ya vienen validados por sanitizeGameSettings.
    return new TruthsEngine(
      players,
      settings as unknown as TruthsSettings,
      callbacks,
    );
  },
};
