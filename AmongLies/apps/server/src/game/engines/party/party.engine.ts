import type {
  GameAction,
  GameId,
  PartyCommonPhase,
  PartyPlayerView,
  PartySettings,
  Player,
} from '@amonglies/shared';
import type {
  ActionContext,
  EngineCallbacks,
  GameEngine,
  GameView,
  PlayerGameStats,
} from '../../engine.js';
import { PausableTimers } from '../core/timers.js';

/** Cuánto dura la pantalla de puntos entre rondas (si nadie toca "Seguir"). */
export const ROUND_END_SECONDS = 15;

const PHASE_TIMER = 'phase';

export type PartyCommonView<
  TGame extends GameId,
  TPhase extends string,
  TSettings extends PartySettings,
> = PartyPlayerView<TGame, TPhase, TSettings>;

/**
 * Esqueleto de los juegos de rondas con puntaje individual: rondas, timer de
 * cada fase (con pausa), pantalla de puntos con "Seguir", salida de jugadores
 * y estadísticas. Cada juego implementa lo que pasa dentro de la ronda y llama
 * a `finishRound` con los puntos de cada jugador.
 */
export abstract class PartyEngine<
  TGame extends GameId,
  TPhase extends string,
  TSettings extends PartySettings,
> implements GameEngine {
  protected players: Player[];
  protected phase: TPhase | PartyCommonPhase = 'round-end';
  protected round = 0;
  protected paused = false;
  private scores: Record<string, number> = {};
  private roundPoints: Record<string, number> = {};
  private continueVotes: string[] = [];
  private roundsPlayed = new Map<string, number>();
  private timers = new PausableTimers();

  constructor(
    protected readonly gameId: TGame,
    players: Player[],
    protected readonly settings: TSettings,
    protected readonly callbacks: EngineCallbacks,
  ) {
    this.players = players;
  }

  // ─── Lo que aporta cada juego ────────────────────────────────────────────

  /** Prepara la ronda y arranca su primera fase (con `setPhase`). */
  protected abstract startRound(): void;
  /** Acciones propias del juego. `undefined` = no es una acción de este juego. */
  protected abstract handleRoundAction(
    playerId: string,
    action: GameAction,
    ctx: ActionContext,
  ): string | null | undefined;
  /** Completa la vista común con lo propio del juego. */
  protected abstract buildView(
    playerId: string,
    common: PartyCommonView<TGame, TPhase, TSettings>,
  ): GameView;
  /** Se fue un jugador: el juego limpia lo suyo y, si hace falta, avanza. */
  protected abstract onPlayerRemoved(playerId: string): void;

  // ─── GameEngine ──────────────────────────────────────────────────────────

  start(): void {
    this.nextRound();
  }

  getStateForPlayer(playerId: string): GameView {
    return this.buildView(playerId, {
      gameId: this.gameId,
      phase: this.phase,
      round: this.round,
      totalRounds: this.settings.rounds,
      scores: { ...this.scores },
      roundPoints: { ...this.roundPoints },
      continueVotes: [...this.continueVotes],
      timeLeftMs: this.timers.remaining(PHASE_TIMER),
      settings: this.settings,
      paused: this.paused,
    });
  }

  handleAction(
    playerId: string,
    action: GameAction,
    ctx: ActionContext,
  ): string | null {
    if (this.paused) return 'game_paused';
    if (!this.hasPlayer(playerId)) return null;
    if (action.type === 'continue') {
      this.handleContinue(playerId);
      return null;
    }
    return this.handleRoundAction(playerId, action, ctx) ?? null;
  }

  canChat(): boolean {
    return true;
  }

  hasPlayer(playerId: string): boolean {
    return this.players.some((p) => p.id === playerId);
  }

  pause(): void {
    if (this.paused || this.phase === 'game-end') return;
    this.paused = true;
    this.timers.pause();
    this.callbacks.onStateUpdate();
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.timers.resume();
    this.callbacks.onStateUpdate();
  }

  removePlayer(playerId: string): void {
    if (!this.hasPlayer(playerId)) return;
    this.players = this.players.filter((p) => p.id !== playerId);
    this.continueVotes = this.continueVotes.filter((id) => id !== playerId);
    if (this.phase === 'game-end') {
      this.callbacks.onStateUpdate();
      return;
    }
    if (this.phase === 'round-end') {
      if (this.everyoneContinued()) this.afterRoundEnd();
      else this.callbacks.onStateUpdate();
      return;
    }
    this.onPlayerRemoved(playerId);
    this.callbacks.onStateUpdate();
  }

  /** Rondas jugadas y puntos de cada jugador que sigue en el juego. */
  getPlayerStats(): PlayerGameStats[] {
    return this.players.map((p) => ({
      playerId: p.id,
      partidasPlayed: this.roundsPlayed.get(p.id) ?? 0,
      partidasAsImpostor: 0,
      partidasWonAsImpostor: 0,
      partidasAsInnocent: 0,
      partidasWonAsInnocent: 0,
      correctVotes: 0,
      innocentVotes: 0,
      points: this.scores[p.id] ?? 0,
    }));
  }

  destroy(): void {
    this.timers.clearAll();
  }

  // ─── Helpers para los juegos ─────────────────────────────────────────────

  /** Cambia de fase. Con `seconds`, al vencer el tiempo se llama a `onTimeout`. */
  protected setPhase(
    phase: TPhase | PartyCommonPhase,
    seconds?: number,
    onTimeout?: () => void,
  ): void {
    this.timers.clear(PHASE_TIMER);
    this.phase = phase;
    if (seconds && onTimeout) {
      this.timers.set(PHASE_TIMER, seconds * 1000, onTimeout);
    }
    this.callbacks.onPhaseChange(phase);
    this.callbacks.onStateUpdate();
  }

  /** Termina la ronda: suma los puntos y muestra la pantalla de puntos. */
  protected finishRound(points: Record<string, number>): void {
    this.roundPoints = {};
    for (const player of this.players) {
      const gained = Math.max(0, Math.round(points[player.id] ?? 0));
      this.roundPoints[player.id] = gained;
      this.scores[player.id] = (this.scores[player.id] ?? 0) + gained;
      this.roundsPlayed.set(
        player.id,
        (this.roundsPlayed.get(player.id) ?? 0) + 1,
      );
    }
    this.continueVotes = [];
    this.setPhase('round-end', ROUND_END_SECONDS, () => this.afterRoundEnd());
  }

  protected isLastRound(): boolean {
    return this.round >= this.settings.rounds;
  }

  protected shuffle<T>(items: T[]): T[] {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  // ─── Rondas ──────────────────────────────────────────────────────────────

  private nextRound(): void {
    this.round++;
    this.continueVotes = [];
    this.callbacks.onRoundStart({ partida: 0, ronda: this.round });
    this.startRound();
  }

  private handleContinue(playerId: string): void {
    if (this.phase !== 'round-end') return;
    if (this.continueVotes.includes(playerId)) return;
    this.continueVotes.push(playerId);
    if (this.everyoneContinued()) this.afterRoundEnd();
    else this.callbacks.onStateUpdate();
  }

  private everyoneContinued(): boolean {
    return this.continueVotes.length >= this.players.length;
  }

  private afterRoundEnd(): void {
    if (this.phase !== 'round-end') return;
    if (this.isLastRound()) {
      this.setPhase('game-end');
      this.callbacks.onGameEnd();
      return;
    }
    this.nextRound();
  }
}
