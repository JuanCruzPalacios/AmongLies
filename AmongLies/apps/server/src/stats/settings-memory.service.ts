import { Injectable, Logger } from '@nestjs/common';
import type { GameId, GameSettingsValues } from '@amonglies/shared';

/** Lo que una cuenta usó con un juego, por cantidad de jugadores. */
export type SettingsMemories = Record<number, GameSettingsValues>;

/**
 * Recuerda en Supabase cómo configura cada cuenta cada juego según cuántos
 * jugadores hay (tabla `game_setting_memories`). Si Supabase no está o falla,
 * no pasa nada: la sala usa el ajuste inteligente.
 */
@Injectable()
export class SettingsMemoryService {
  private readonly logger = new Logger(SettingsMemoryService.name);
  private readonly url = process.env.SUPABASE_URL;
  private readonly secretKey = process.env.SUPABASE_SECRET_KEY;

  private get enabled(): boolean {
    return Boolean(this.url && this.secretKey);
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { apikey: this.secretKey!, ...extra };
  }

  private query(userId: string, gameId: GameId): string {
    return `user_id=eq.${encodeURIComponent(userId)}&game_id=eq.${encodeURIComponent(gameId)}`;
  }

  async load(userId: string, gameId: GameId): Promise<SettingsMemories> {
    if (!this.enabled) return {};
    try {
      const response = await fetch(
        `${this.url}/rest/v1/game_setting_memories?select=player_count,settings&${this.query(userId, gameId)}`,
        { headers: this.headers() },
      );
      if (!response.ok) throw new Error(`${response.status}`);
      const rows = (await response.json()) as {
        player_count: number;
        settings: GameSettingsValues;
      }[];
      return Object.fromEntries(rows.map((r) => [r.player_count, r.settings]));
    } catch (error) {
      this.logger.error(
        `No se leyó la configuración guardada: ${String(error)}`,
      );
      return {};
    }
  }

  /** Guarda lo que difiere del ajuste inteligente; si no difiere nada, borra la fila. */
  async save(
    userId: string,
    gameId: GameId,
    playerCount: number,
    settings: GameSettingsValues,
  ): Promise<void> {
    if (!this.enabled) return;
    const where = `${this.query(userId, gameId)}&player_count=eq.${playerCount}`;
    try {
      const response =
        Object.keys(settings).length === 0
          ? await fetch(`${this.url}/rest/v1/game_setting_memories?${where}`, {
              method: 'DELETE',
              headers: this.headers(),
            })
          : await fetch(`${this.url}/rest/v1/game_setting_memories`, {
              method: 'POST',
              headers: this.headers({
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates,return=minimal',
              }),
              body: JSON.stringify({
                user_id: userId,
                game_id: gameId,
                player_count: playerCount,
                settings,
                updated_at: new Date().toISOString(),
              }),
            });
      if (!response.ok)
        throw new Error(`${response.status} ${await response.text()}`);
    } catch (error) {
      this.logger.error(`No se guardó la configuración: ${String(error)}`);
    }
  }
}
