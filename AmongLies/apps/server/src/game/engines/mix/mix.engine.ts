import type {
  GameAction,
  GameDefinition,
  GameId,
  GameSettingsValues,
  Locale,
  MixPhase,
  MixPlayerView,
  MixSettings,
  Player,
} from '@amonglies/shared';
import {
  MIX_GAMES,
  getWordListsForGame,
  mixIncludeKey,
  resolveMixGameSettings,
} from '@amonglies/shared';
import type {
  ActionContext,
  EngineCallbacks,
  GameContext,
  GameEngine,
  GameRegistration,
  GameStatsEntry,
  GameView,
  PlayerGameStats,
} from '../../engine.js';
import { getDefaultGameSettings } from '../../settings.js';
import { PausableTimers } from '../core/timers.js';

/** Cuánto se ve la pantalla final de cada juego antes del marcador general. */
export const GAME_RESULT_SECONDS = 8;
/** Cuánto dura el marcador general entre juegos (si no tocan "Seguir"). */
export const INTERMISSION_SECONDS = 15;

const PHASE_TIMER = 'phase';

/**
 * Ajustes de "ronda corta" de un juego: los automáticos para la cantidad de
 * jugadores que hay ahora (más los manuales del admin) y las listas de palabras.
 */
function settingsFor(
  def: GameDefinition,
  mix: GameSettingsValues,
  players: number,
  locale: Locale,
): GameSettingsValues {
  const { selectedWordLists } = getDefaultGameSettings(def, locale);
  const settings = resolveMixGameSettings(def, mix, players);
  return def.usesWordLists ? { ...settings, selectedWordLists } : settings;
}

/** Los juegos elegidos para el sorteo que tienen motor. */
function poolFor(
  settings: GameSettingsValues,
  getRegistration: (id: GameId) => GameRegistration | undefined,
): GameDefinition[] {
  return MIX_GAMES.filter(
    (g) => settings[mixIncludeKey(g.id)] !== false && getRegistration(g.id),
  );
}

/**
 * Modo aleatorio. Para el resto del servidor es un juego más: por dentro crea
 * el motor de cada juego sorteado (configurado como una ronda corta), le pasa
 * las acciones, suma sus puntos al marcador general y sigue con otro juego.
 */
export class MixEngine implements GameEngine {
  private players: Player[];
  private phase: MixPhase = 'playing';
  private gameNumber = 0;
  private currentId: GameId | null = null;
  private current: GameEngine | null = null;
  private scores: Record<string, number> = {};
  private lastGamePoints: Record<string, number> = {};
  private continueVotes: string[] = [];
  private paused = false;
  private timers = new PausableTimers();
  private statsByGame: GameStatsEntry[] = [];
  private readonly pool: GameDefinition[];

  constructor(
    players: Player[],
    private readonly settings: MixSettings,
    private readonly callbacks: EngineCallbacks,
    private readonly context: GameContext,
    private readonly getRegistration: (
      id: GameId,
    ) => GameRegistration | undefined,
  ) {
    this.players = players;
    this.pool = poolFor(settings, getRegistration);
  }

  start(): void {
    this.nextGame();
  }

  getStateForPlayer(playerId: string): GameView {
    const view: MixPlayerView = {
      gameId: 'mix',
      phase: this.phase,
      gameNumber: this.gameNumber,
      totalGames: this.settings.games,
      currentGameId: this.currentId,
      current:
        this.phase === 'playing' && this.current
          ? (this.current.getStateForPlayer(
              playerId,
            ) as MixPlayerView['current'])
          : null,
      scores: { ...this.scores },
      lastGamePoints: { ...this.lastGamePoints },
      continueVotes: [...this.continueVotes],
      timeLeftMs: this.timers.remaining(PHASE_TIMER),
      paused: this.paused,
      settings: this.settings,
    };
    return view;
  }

  handleAction(
    playerId: string,
    action: GameAction,
    ctx: ActionContext,
  ): string | null {
    if (this.paused) return 'game_paused';
    if (action.type === 'mix-continue') {
      this.handleContinue(playerId);
      return null;
    }
    if (this.phase !== 'playing' || !this.current) return null;
    return this.current.handleAction(playerId, action, ctx);
  }

  canChat(playerId: string): boolean {
    return this.phase === 'playing' && this.current
      ? this.current.canChat(playerId)
      : true;
  }

  hasPlayer(playerId: string): boolean {
    return this.players.some((p) => p.id === playerId);
  }

  pause(): void {
    if (this.paused || this.phase === 'game-end') return;
    this.paused = true;
    this.timers.pause();
    this.current?.pause();
    this.callbacks.onStateUpdate();
  }

  resume(): void {
    if (!this.paused) return;
    this.paused = false;
    this.timers.resume();
    this.current?.resume();
    this.callbacks.onStateUpdate();
  }

  removePlayer(playerId: string): void {
    if (!this.hasPlayer(playerId)) return;
    this.players = this.players.filter((p) => p.id !== playerId);
    this.continueVotes = this.continueVotes.filter((id) => id !== playerId);
    this.current?.removePlayer(playerId);
    if (
      this.phase === 'intermission' &&
      this.continueVotes.length >= this.players.length
    ) {
      this.afterIntermission();
      return;
    }
    this.callbacks.onStateUpdate();
  }

  /** Las estadísticas se guardan por juego, en el juego que se jugó. */
  getPlayerStats(): PlayerGameStats[] {
    return [];
  }

  getStatsByGame(): GameStatsEntry[] {
    return this.statsByGame;
  }

  destroy(): void {
    this.timers.clearAll();
    this.current?.destroy();
  }

  // ─── Juegos ──────────────────────────────────────────────────────────────

  private nextGame(): void {
    this.current?.destroy();
    this.gameNumber++;
    // Sólo los que se pueden jugar con los que quedan, y sin repetir el anterior.
    const playable = this.pool.filter(
      (g) => g.minPlayers <= this.players.length,
    );
    const options = playable.length > 0 ? playable : this.pool;
    const candidates =
      options.length > 1
        ? options.filter((g) => g.id !== this.currentId)
        : options;
    const def = candidates[Math.floor(Math.random() * candidates.length)];
    const registration = this.getRegistration(def.id)!;
    const settings = settingsFor(
      def,
      this.settings,
      this.players.length,
      this.context.locale,
    );
    const wordLists = getWordListsForGame(def, this.context.locale);

    this.currentId = def.id;
    this.continueVotes = [];
    this.phase = 'playing';
    this.timers.clear(PHASE_TIMER);
    this.current = registration.create(
      [...this.players],
      settings,
      {
        onStateUpdate: () => this.callbacks.onStateUpdate(),
        onPhaseChange: (phase) => this.callbacks.onPhaseChange(phase),
        onRoundStart: (info) => this.callbacks.onRoundStart(info),
        onDraw: (event) => this.callbacks.onDraw?.(event),
        onGameEnd: () => this.gameFinished(),
      },
      wordLists,
      this.context,
    );
    this.callbacks.onPhaseChange('playing');
    this.current.start();
  }

  /** Terminó el juego sorteado: se suman sus puntos y se ve su pantalla final. */
  private gameFinished(): void {
    const stats = this.current!.getPlayerStats();
    this.statsByGame.push({ gameId: this.currentId!, stats });
    this.lastGamePoints = {};
    for (const player of this.players) {
      const points = stats.find((s) => s.playerId === player.id)?.points ?? 0;
      this.lastGamePoints[player.id] = points;
      this.scores[player.id] = (this.scores[player.id] ?? 0) + points;
    }
    // Se deja ver la pantalla final del juego (p. ej. quién era el impostor).
    this.timers.set(PHASE_TIMER, GAME_RESULT_SECONDS * 1000, () =>
      this.showIntermission(),
    );
    this.callbacks.onStateUpdate();
  }

  private showIntermission(): void {
    this.current?.destroy();
    this.current = null;
    this.continueVotes = [];
    this.phase = 'intermission';
    this.timers.set(PHASE_TIMER, INTERMISSION_SECONDS * 1000, () =>
      this.afterIntermission(),
    );
    this.callbacks.onPhaseChange('intermission');
    this.callbacks.onStateUpdate();
  }

  private handleContinue(playerId: string): void {
    if (this.phase !== 'intermission' || !this.hasPlayer(playerId)) return;
    if (this.continueVotes.includes(playerId)) return;
    this.continueVotes.push(playerId);
    if (this.continueVotes.length >= this.players.length)
      this.afterIntermission();
    else this.callbacks.onStateUpdate();
  }

  private afterIntermission(): void {
    if (this.phase !== 'intermission') return;
    this.timers.clear(PHASE_TIMER);
    if (this.gameNumber >= this.settings.games) {
      this.phase = 'game-end';
      this.callbacks.onPhaseChange('game-end');
      this.callbacks.onStateUpdate();
      this.callbacks.onGameEnd();
      return;
    }
    this.nextGame();
  }
}

/** El registro necesita el de los demás juegos: se arma con una función de búsqueda. */
export function createMixRegistration(
  getRegistration: (id: GameId) => GameRegistration | undefined,
): GameRegistration {
  return {
    validateStart(_players, settings) {
      return poolFor(settings, getRegistration).length === 0
        ? 'no_games_selected'
        : null;
    },
    create(players, settings, callbacks, _wordLists, context) {
      return new MixEngine(
        players,
        settings as MixSettings,
        callbacks,
        context ?? { locale: 'es' },
        getRegistration,
      );
    },
  };
}
