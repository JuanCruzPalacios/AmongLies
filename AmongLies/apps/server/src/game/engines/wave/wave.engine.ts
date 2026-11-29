import type {
  GameAction,
  Locale,
  Player,
  WavePhase,
  WavePlayerView,
  WaveReveal,
  WaveScale,
  WaveSettings,
} from '@amonglies/shared';
import { WAVE_SCALES } from '@amonglies/shared';
import type {
  EngineCallbacks,
  GameRegistration,
  GameView,
} from '../../engine.js';
import { PartyCommonView, PartyEngine } from '../party/party.engine.js';
import { validateRankingWord } from '../ranking/ranking.rules.js';

/** Cuánto se ve la revelación de cada turno. */
export const WAVE_REVEAL_SECONDS = 8;

/** Puntos según la distancia al punto secreto (0 a 100). */
export function wavePoints(guess: number, target: number): number {
  const distance = Math.abs(guess - target);
  if (distance <= 4) return 4;
  if (distance <= 9) return 3;
  if (distance <= 19) return 2;
  return 0;
}

/** El punto secreto: lejos de los bordes, para que haya lugar a los dos lados. */
export function pickTarget(random: () => number = Math.random): number {
  return 5 + Math.floor(random() * 91);
}

/**
 * Onda, versión individual. Por turnos, un psíquico ve un punto secreto en una
 * escala y da una pista; cada uno marca su dial en secreto. Ni el punto ni los
 * diales ajenos salen del servidor antes de la revelación.
 */
export class WaveEngine extends PartyEngine<'wave', WavePhase, WaveSettings> {
  private psychics: string[] = [];
  private turnIndex = 0;
  private scale: WaveScale = { left: '', right: '' };
  private target = 50;
  private clue: string | null = null;
  private guesses: Record<string, number> = {};
  private reveal: WaveReveal | null = null;
  private pointsThisRound: Record<string, number> = {};
  private scalesLeft: WaveScale[];

  constructor(
    players: Player[],
    settings: WaveSettings,
    callbacks: EngineCallbacks,
    private readonly locale: Locale,
  ) {
    super('wave', players, settings, callbacks);
    this.scalesLeft = this.shuffle(WAVE_SCALES[locale] ?? WAVE_SCALES.es);
  }

  protected startRound(): void {
    const order = this.shuffle(this.players.map((p) => p.id));
    const limit = this.settings.psychicsPerRound;
    this.psychics = limit > 0 ? order.slice(0, limit) : order;
    this.turnIndex = -1;
    this.pointsThisRound = {};
    this.nextTurn();
  }

  protected handleRoundAction(
    playerId: string,
    action: GameAction,
  ): string | null | undefined {
    switch (action.type) {
      case 'give-clue':
        return this.handleClue(playerId, action.payload);
      case 'set-guess':
        return this.handleGuess(playerId, action.payload);
    }
    return undefined;
  }

  protected onPlayerRemoved(playerId: string): void {
    delete this.guesses[playerId];
    const wasPsychic = this.psychic() === playerId;
    const index = this.psychics.indexOf(playerId);
    if (index !== -1) {
      this.psychics.splice(index, 1);
      if (
        index < this.turnIndex ||
        (index === this.turnIndex && this.phase === 'reveal')
      )
        this.turnIndex--;
    }
    if (wasPsychic && (this.phase === 'clue' || this.phase === 'guessing')) {
      // Se fue el psíquico: su turno no cuenta.
      this.turnIndex--;
      this.nextTurn();
      return;
    }
    if (this.phase === 'guessing' && this.everyoneGuessed()) this.showReveal();
  }

  protected buildView(
    playerId: string,
    common: PartyCommonView<'wave', WavePhase, WaveSettings>,
  ): GameView {
    const inTurn = ['clue', 'guessing', 'reveal'].includes(this.phase);
    const psychic = inTurn ? (this.psychic() ?? null) : null;
    const view: WavePlayerView = {
      ...common,
      scale: this.scale,
      psychicId: psychic,
      turnNumber: this.turnIndex + 1,
      totalTurns: this.psychics.length,
      target:
        this.phase === 'reveal' || (inTurn && psychic === playerId)
          ? this.target
          : null,
      clue: inTurn ? this.clue : null,
      myGuess: this.guesses[playerId] ?? null,
      guessCount: Object.keys(this.guesses).length,
      reveal: this.phase === 'reveal' ? this.reveal : null,
    };
    return view;
  }

  // ─── Turnos ──────────────────────────────────────────────────────────────

  private psychic(): string | undefined {
    return this.psychics[this.turnIndex];
  }

  private nextTurn(): void {
    this.turnIndex++;
    this.clue = null;
    this.guesses = {};
    this.reveal = null;
    if (!this.psychic()) {
      this.finishRound(this.pointsThisRound);
      return;
    }
    if (this.scalesLeft.length === 0)
      this.scalesLeft = this.shuffle(
        WAVE_SCALES[this.locale] ?? WAVE_SCALES.es,
      );
    this.scale = this.scalesLeft.pop()!;
    this.target = pickTarget();
    // Si el psíquico no da la pista a tiempo, su turno se saltea.
    this.setPhase('clue', this.settings.clueTimeSeconds, () => this.nextTurn());
  }

  private handleClue(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'clue' || playerId !== this.psychic()) return null;
    const result = validateRankingWord(raw);
    if (!result.ok) return result.error;
    this.clue = result.word;
    this.setPhase('guessing', this.settings.guessTimeSeconds, () =>
      this.showReveal(),
    );
    return null;
  }

  private handleGuess(playerId: string, raw: unknown): string | null {
    if (this.phase !== 'guessing' || playerId === this.psychic()) return null;
    if (playerId in this.guesses) return null;
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
    this.guesses[playerId] = Math.min(100, Math.max(0, Math.round(raw)));
    if (this.everyoneGuessed()) this.showReveal();
    else this.callbacks.onStateUpdate();
    return null;
  }

  private everyoneGuessed(): boolean {
    const psychic = this.psychic();
    return this.players
      .filter((p) => p.id !== psychic)
      .every((p) => p.id in this.guesses);
  }

  private showReveal(): void {
    const psychic = this.psychic()!;
    const points: Record<string, number> = {};
    const others = this.players.filter((p) => p.id !== psychic);
    for (const p of others) {
      const guess = this.guesses[p.id];
      points[p.id] = guess === undefined ? 0 : wavePoints(guess, this.target);
    }
    // El psíquico suma el promedio de los demás: le conviene dar una pista clara.
    const total = others.reduce((sum, p) => sum + points[p.id], 0);
    points[psychic] = others.length ? Math.round(total / others.length) : 0;
    for (const [id, n] of Object.entries(points))
      this.pointsThisRound[id] = (this.pointsThisRound[id] ?? 0) + n;
    this.reveal = { target: this.target, guesses: { ...this.guesses }, points };
    this.setPhase('reveal', WAVE_REVEAL_SECONDS, () => this.nextTurn());
  }
}

export const WAVE_REGISTRATION: GameRegistration = {
  validateStart() {
    return null;
  },
  create(players, settings, callbacks, _wordLists, context) {
    // Los ajustes ya vienen validados por sanitizeGameSettings.
    return new WaveEngine(
      players,
      settings as unknown as WaveSettings,
      callbacks,
      context?.locale ?? 'es',
    );
  },
};
