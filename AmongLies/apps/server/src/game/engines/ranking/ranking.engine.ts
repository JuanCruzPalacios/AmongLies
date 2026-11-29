import { randomUUID } from 'node:crypto';
import type {
  GameAction,
  Locale,
  Player,
  RankingCard,
  RankingPhase,
  RankingPlayerView,
  RankingRoundResult,
  RankingSettings,
  RankingTheme,
} from '@amonglies/shared';
import { RANKING_THEMES } from '@amonglies/shared';
import type {
  EngineCallbacks,
  GameRegistration,
  GameView,
} from '../../engine.js';
import { PartyCommonView, PartyEngine } from '../party/party.engine.js';
import {
  dealNumbers,
  scoreRankingRound,
  validateRankingWord,
} from './ranking.rules.js';

interface SecretCard extends RankingCard {
  authorId: string;
  number: number;
}

/**
 * Ranking secreto. Cada jugador recibe un número del 1 al 100 y escribe una
 * palabra que lo represente en la escala del tema; después cada uno ordena las
 * palabras de todos. Los números y el autor de cada palabra no salen del
 * servidor hasta la pantalla de puntos.
 */
export class RankingEngine extends PartyEngine<
  'ranking',
  RankingPhase,
  RankingSettings
> {
  private theme: RankingTheme = { title: '', low: '', high: '' };
  private numbers = new Map<string, number>();
  private words = new Map<string, string>();
  private cards: SecretCard[] = [];
  private orders = new Map<string, string[]>();
  private lastResult: RankingRoundResult | null = null;
  private themesLeft: RankingTheme[];

  constructor(
    players: Player[],
    settings: RankingSettings,
    callbacks: EngineCallbacks,
    locale: Locale,
  ) {
    super('ranking', players, settings, callbacks);
    this.themesLeft = this.shuffle(RANKING_THEMES[locale] ?? RANKING_THEMES.es);
  }

  protected startRound(): void {
    if (this.themesLeft.length === 0)
      this.themesLeft = this.shuffle(RANKING_THEMES.es);
    this.theme = this.themesLeft.pop()!;
    const numbers = dealNumbers(this.players.length);
    this.numbers = new Map(this.players.map((p, i) => [p.id, numbers[i]]));
    this.words.clear();
    this.orders.clear();
    this.cards = [];
    this.lastResult = null;
    this.setPhase('writing', this.settings.writeTimeSeconds, () =>
      this.startOrdering(),
    );
  }

  protected handleRoundAction(
    playerId: string,
    action: GameAction,
  ): string | null | undefined {
    switch (action.type) {
      case 'submit-word':
        return this.handleWord(playerId, action.payload);
      case 'submit-order':
        return this.handleOrder(playerId, action.payload);
    }
    return undefined;
  }

  protected onPlayerRemoved(playerId: string): void {
    this.numbers.delete(playerId);
    this.words.delete(playerId);
    this.orders.delete(playerId);
    if (this.phase === 'ordering') {
      const gone = this.cards
        .filter((c) => c.authorId === playerId)
        .map((c) => c.id);
      this.cards = this.cards.filter((c) => c.authorId !== playerId);
      for (const [id, order] of this.orders)
        this.orders.set(
          id,
          order.filter((c) => !gone.includes(c)),
        );
    }
    this.advanceIfEveryoneDone();
  }

  protected buildView(
    playerId: string,
    common: PartyCommonView<'ranking', RankingPhase, RankingSettings>,
  ): GameView {
    const roundOver = this.phase === 'round-end' || this.phase === 'game-end';
    const view: RankingPlayerView = {
      ...common,
      theme: this.theme,
      myNumber: this.numbers.get(playerId) ?? null,
      myWord: this.words.get(playerId) ?? null,
      doneCount: this.phase === 'writing' ? this.words.size : this.orders.size,
      cards:
        this.phase === 'ordering' || roundOver
          ? this.cards.map((c) => ({
              id: c.id,
              text: c.text,
              authorId:
                this.settings.showAuthors || roundOver ? c.authorId : null,
            }))
          : [],
      myOrder: this.orders.get(playerId) ?? null,
      lastResult: roundOver ? this.lastResult : null,
    };
    return view;
  }

  // ─── Fases ───────────────────────────────────────────────────────────────

  private handleWord(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'writing') return null;
    if (this.words.has(playerId)) return null;
    const result = validateRankingWord(raw);
    if (!result.ok) return result.error;
    this.words.set(playerId, result.word);
    if (!this.advanceIfEveryoneDone()) this.callbacks.onStateUpdate();
    return null;
  }

  private handleOrder(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'ordering' || this.orders.has(playerId)) return null;
    const ids = this.cards.map((c) => c.id);
    if (
      !Array.isArray(raw) ||
      raw.length !== ids.length ||
      new Set(raw).size !== ids.length ||
      !raw.every((id) => typeof id === 'string' && ids.includes(id))
    )
      return 'invalid_order';
    this.orders.set(playerId, raw as string[]);
    if (!this.advanceIfEveryoneDone()) this.callbacks.onStateUpdate();
    return null;
  }

  /** Si ya escribieron (u ordenaron) todos, pasa a la fase siguiente. */
  private advanceIfEveryoneDone(): boolean {
    const everyone = this.players.length;
    if (this.phase === 'writing' && this.words.size >= everyone) {
      this.startOrdering();
      return true;
    }
    if (this.phase === 'ordering' && this.orders.size >= everyone) {
      this.reveal();
      return true;
    }
    return false;
  }

  private startOrdering(): void {
    this.cards = this.shuffle(
      [...this.words].map(([authorId, text]) => ({
        id: randomUUID().slice(0, 8),
        text,
        authorId,
        number: this.numbers.get(authorId)!,
      })),
    );
    // Con menos de dos palabras no hay nada que ordenar.
    if (this.cards.length < 2) {
      this.reveal();
      return;
    }
    this.setPhase('ordering', this.settings.orderTimeSeconds, () =>
      this.reveal(),
    );
  }

  private reveal(): void {
    const sorted = [...this.cards].sort((a, b) => a.number - b.number);
    const realOrder = sorted.map((c) => c.id);
    const playerIds = this.players.map((p) => p.id);
    const authorOf = Object.fromEntries(
      this.cards.map((c) => [c.id, c.authorId]),
    );
    const orders = Object.fromEntries(
      playerIds.map((id) => [id, this.orders.get(id) ?? null]),
    );
    const scores = scoreRankingRound(realOrder, orders, authorOf, playerIds);

    this.lastResult = {
      theme: this.theme,
      cards: sorted.map((c) => ({
        id: c.id,
        text: c.text,
        authorId: c.authorId,
        number: c.number,
      })),
      players: Object.fromEntries(
        playerIds.map((id) => [id, { ...scores[id], order: orders[id] }]),
      ),
    };
    this.finishRound(
      Object.fromEntries(
        playerIds.map((id) => [
          id,
          scores[id].orderPoints + scores[id].communicatePoints,
        ]),
      ),
    );
  }
}

export const RANKING_REGISTRATION: GameRegistration = {
  validateStart(players) {
    return players.length > 100 ? 'too_many_players' : null;
  },
  create(players, settings, callbacks, _wordLists, context) {
    // Los ajustes ya vienen validados por sanitizeGameSettings.
    return new RankingEngine(
      players,
      settings as unknown as RankingSettings,
      callbacks,
      context?.locale ?? 'es',
    );
  },
};
