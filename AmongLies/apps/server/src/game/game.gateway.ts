import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { GATEWAY_OPTIONS } from '../gateway.options.js';
import { v4 as uuid } from 'uuid';
import type { ChatMessage, GameAction, GameId, Room } from '@amonglies/shared';
import {
  getGameDefinition,
  getWordListById,
  settingsToRemember,
} from '@amonglies/shared';
import { GameService } from './game.service.js';
import { LobbySettings } from './lobby-settings.js';
import { getDecider } from '@amonglies/shared';
import { RoomStore } from '../room/room.store.js';
import { PlayerService } from '../player/player.service.js';
import { StatsService } from '../stats/stats.service.js';
import { WorkshopService } from '../workshop/workshop.service.js';
import { SettingsMemoryService } from '../stats/settings-memory.service.js';

@WebSocketGateway(GATEWAY_OPTIONS)
export class GameGateway {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly gameService: GameService,
    private readonly roomStore: RoomStore,
    private readonly playerService: PlayerService,
    private readonly statsService: StatsService,
    private readonly workshopService: WorkshopService,
    private readonly memoryService: SettingsMemoryService,
  ) {
    roomStore.onRoomDeleted((code) => this.lobbySettings.delete(code));
  }

  /** Ajustes del juego elegido de cada sala (inteligente + recordado + cambiado). */
  private readonly lobbySettings = new Map<string, LobbySettings>();

  @SubscribeMessage('game:select')
  handleSelectGame(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { gameId: string },
  ) {
    const room = this.getAdminRoom(client);
    if (!room || room.state !== 'lobby') return;

    const definition = getGameDefinition(data?.gameId);
    // Volver a tocar el juego ya elegido no borra los ajustes.
    if (!definition || definition.id === room.selectedGameId) return;

    room.selectedGameId = definition.id;
    const lobby = this.lobbySettings.get(room.code);
    if (lobby) lobby.select(definition);
    else this.lobbySettings.set(room.code, new LobbySettings(definition));
    this.refreshSettings(room);
    void this.loadMemories(room);
  }

  @SubscribeMessage('game:update-settings')
  async handleUpdateSettings(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: unknown,
  ) {
    const room = this.getAdminRoom(client);
    if (!room || room.state !== 'lobby' || !room.selectedGameId) return;

    await this.loadWorkshopLists(client, room, data);
    const lobby = this.lobbyFor(room);
    if (!lobby) return;
    lobby.applyInput(
      data,
      room.settings.locale,
      this.roomStore.getCustomLists(room.code),
    );
    this.refreshSettings(room);
  }

  // ─── Ajuste inteligente y configuración recordada ───────────────────────

  private lobbyFor(room: Room): LobbySettings | undefined {
    const def = room.selectedGameId
      ? getGameDefinition(room.selectedGameId)
      : undefined;
    if (!def) return undefined;
    let lobby = this.lobbySettings.get(room.code);
    if (!lobby || lobby.game.id !== def.id) {
      lobby = new LobbySettings(def);
      this.lobbySettings.set(room.code, lobby);
    }
    return lobby;
  }

  /** Recalcula los ajustes con los jugadores que hay y los manda a la sala. */
  private refreshSettings(room: Room): void {
    const lobby = this.lobbyFor(room);
    if (!lobby || room.state !== 'lobby') return;
    const { values, meta } = lobby.resolve(
      room.players.length,
      room.settings.locale,
    );
    room.gameSettings = values;
    room.gameSettingsMeta = meta;
    this.server.to(room.code).emit('room:updated', { room });
  }

  /** La cuenta del admin (los invitados no tienen configuración guardada). */
  private adminUserId(room: Room): string | null {
    return this.playerService.getUserIdByPlayerId(room.adminId);
  }

  /** Trae cómo configuró el admin este juego otras veces y recalcula. */
  private async loadMemories(room: Room): Promise<void> {
    const lobby = this.lobbyFor(room);
    if (!lobby) return;
    const userId = this.adminUserId(room);
    const gameId = lobby.game.id;
    const key = userId ? `${userId}:${gameId}` : null;
    if (!lobby.needsMemory(key)) return;
    const memories = userId
      ? await this.memoryService.load(userId, gameId)
      : {};
    // Si mientras tanto cambió el juego o el admin, esto ya no sirve.
    const current = this.roomStore.getRoom(room.code);
    if (
      !current ||
      this.lobbyFor(current) !== lobby ||
      lobby.game.id !== gameId
    )
      return;
    if (this.adminUserId(current) !== userId) return;
    lobby.setMemories(key, memories);
    this.refreshSettings(current);
  }

  /** Entró o se fue alguien: el ajuste inteligente se adapta a la nueva cantidad. */
  onPlayersChanged(roomCode: string): void {
    const room = this.roomStore.getRoom(roomCode);
    if (room?.state === 'lobby' && room.selectedGameId)
      this.refreshSettings(room);
  }

  /** Cambió el admin: se usa la configuración guardada del nuevo. */
  onAdminChanged(roomCode: string): void {
    const room = this.roomStore.getRoom(roomCode);
    if (room?.selectedGameId) void this.loadMemories(room);
  }

  /** Cambió el idioma de la sala: las listas de palabras pasan a las del idioma nuevo. */
  onLocaleChanged(roomCode: string): void {
    const room = this.roomStore.getRoom(roomCode);
    if (!room) return;
    this.lobbyFor(room)?.resetWordLists();
    this.refreshSettings(room);
  }

  /** Al empezar, se guarda cómo se configuró este juego con esta cantidad de jugadores. */
  private rememberSettings(room: Room): void {
    const lobby = this.lobbyFor(room);
    const userId = this.adminUserId(room);
    if (!lobby || !userId) return;
    const players = room.players.length;
    const values = settingsToRemember(lobby.game, players, room.gameSettings);
    lobby.remember(players, values);
    void this.memoryService.save(userId, lobby.game.id, players, values);
  }

  /**
   * Si el admin eligió listas del workshop que la sala todavía no tiene, las
   * trae de Supabase (tienen que ser suyas o publicadas, y del idioma de la sala).
   */
  private async loadWorkshopLists(
    client: Socket,
    room: Room,
    data: unknown,
  ): Promise<void> {
    const ids = (data as { selectedWordLists?: unknown } | null)
      ?.selectedWordLists;
    const userId = this.playerService.getSession(client.id)?.userId;
    if (!Array.isArray(ids) || !userId) return;
    const loaded = new Set(room.customWordLists.map((l) => l.id));
    const missing = ids
      .filter((id): id is string => typeof id === 'string')
      .filter((id) => !getWordListById(id) && !loaded.has(id))
      .slice(0, 10);
    for (const id of missing) {
      const list = await this.workshopService.wordListFor(
        userId,
        id,
        room.settings.locale,
      );
      if (list) this.roomStore.addCustomList(room.code, list);
    }
  }

  @SubscribeMessage('game:start')
  handleStartGame(@ConnectedSocket() client: Socket) {
    const room = this.getAdminRoom(client);
    if (!room) return;
    if (room.state !== 'lobby') {
      client.emit('game:error', {
        message: 'Game already in progress',
        code: 'game_in_progress',
      });
      return;
    }
    const definition = room.selectedGameId
      ? getGameDefinition(room.selectedGameId)
      : undefined;
    if (!definition) {
      client.emit('game:error', {
        message: 'No game selected',
        code: 'no_game_selected',
      });
      return;
    }
    if (room.players.some((p) => !p.isConnected)) {
      client.emit('game:error', {
        message: 'Someone is disconnected',
        code: 'players_disconnected',
      });
      return;
    }
    if (room.players.length < definition.minPlayers) {
      client.emit('game:error', {
        message: `Need at least ${definition.minPlayers} players`,
        code: 'not_enough_players',
      });
      return;
    }

    const roomCode = room.code;
    const gameId = definition.id;
    const error = this.gameService.startGame(room, {
      onStateUpdate: () => this.broadcastGameState(roomCode),
      onPhaseChange: (phase) =>
        this.server.to(roomCode).emit('game:phase-change', { phase }),
      onRoundStart: ({ partida, ronda }) => {
        // Los juegos de rondas no tienen partidas (partida = 0).
        this.sendSystemMessage(
          roomCode,
          partida > 0
            ? `── Partida ${partida} · Ronda ${ronda} ──`
            : `── Ronda ${ronda} ──`,
        );
      },
      onDraw: (event) => this.server.to(roomCode).emit('game:draw', event),
      onGameEnd: () => {
        this.saveStats(roomCode, gameId);
        // La sala vuelve al lobby para que puedan entrar jugadores nuevos por link,
        // mientras los demás siguen viendo la pantalla final.
        const updatedRoom = this.roomStore.setState(roomCode, 'lobby');
        if (updatedRoom)
          this.server.to(roomCode).emit('room:updated', { room: updatedRoom });
        // Si cambió la cantidad de jugadores durante el juego, se readapta.
        this.onPlayersChanged(roomCode);
      },
    });

    if (error) {
      client.emit('game:error', { message: error, code: error });
      return;
    }

    this.rememberSettings(room);
    this.server.to(roomCode).emit('room:updated', { room });
    this.broadcastGameState(roomCode);
  }

  /** Sólo el admin puede cortar la partida y volver al lobby. */
  @SubscribeMessage('game:back-to-lobby')
  handleBackToLobby(@ConnectedSocket() client: Socket) {
    const room = this.getAdminRoom(client);
    if (!room) return;

    this.gameService.endGame(room.code);
    this.server.to(room.code).emit('room:updated', { room });
  }

  @SubscribeMessage('game:action')
  handleAction(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: GameAction,
  ) {
    const session = this.playerService.getSession(client.id);
    if (!session?.roomCode || !session.playerId) return;
    if (typeof data?.type !== 'string') return;

    const room = this.roomStore.getRoom(session.roomCode);
    if (!room) return;

    const error = this.gameService.handleAction(
      session.roomCode,
      session.playerId,
      data,
      {
        isAdmin: room.adminId === session.playerId,
      },
    );
    if (error) {
      client.emit('game:error', { message: error, code: error });
    }
  }

  /** Quien decide, admin o conectado más antiguo, sigue la partida sin alguien desconectado. */
  @SubscribeMessage('game:continue-without')
  handleContinueWithout(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { playerId?: unknown },
  ) {
    const session = this.playerService.getSession(client.id);
    if (!session?.roomCode) return;
    const room = this.roomStore.getRoom(session.roomCode);
    if (!room || room.state !== 'playing') return;
    if (getDecider(room)?.id !== session.playerId) return;

    const target = room.players.find((p) => p.id === data?.playerId);
    if (!target || target.isConnected) return;
    this.removePlayerFromRoom(room.code, target.id);
  }

  // ─── Conexión de jugadores (lo usa RoomGateway) ─────────────────────────

  /** Si el desconectado está jugando, la partida se congela hasta que vuelva. */
  pauseForDisconnect(roomCode: string, playerId: string): void {
    const engine = this.gameService.getEngine(roomCode);
    const room = this.roomStore.getRoom(roomCode);
    if (!engine || room?.state !== 'playing' || !engine.hasPlayer(playerId))
      return;
    engine.pause();
  }

  /** Al reconectar alguien: reanuda si ya no falta nadie y le reenvía el estado. */
  syncAfterReconnect(roomCode: string): void {
    this.resumeIfNobodyMissing(roomCode);
    this.broadcastGameState(roomCode);
  }

  /**
   * Saca a un jugador de la sala y de la partida en curso (se fue, lo echaron,
   * no volvió a tiempo o se decidió seguir sin él).
   */
  removePlayerFromRoom(roomCode: string, playerId: string): void {
    this.gameService.getEngine(roomCode)?.removePlayer(playerId);
    this.playerService.clearRoom(playerId);

    const result = this.roomStore.removePlayer(roomCode, playerId);
    if (!result) return; // la sala quedó vacía y se borró

    this.server.to(roomCode).emit('room:player-left', {
      playerId,
      newAdminId: result.newAdminId,
    });
    this.resumeIfNobodyMissing(roomCode);
    this.onPlayersChanged(roomCode);
    if (result.newAdminId) this.onAdminChanged(roomCode);
  }

  private resumeIfNobodyMissing(roomCode: string): void {
    const engine = this.gameService.getEngine(roomCode);
    const room = this.roomStore.getRoom(roomCode);
    if (!engine || !room) return;
    const someoneMissing = room.players.some(
      (p) => !p.isConnected && engine.hasPlayer(p.id),
    );
    if (!someoneMissing) engine.resume();
  }

  /** Guarda las estadísticas de los jugadores con cuenta (los invitados no tienen). */
  private saveStats(roomCode: string, gameId: GameId): void {
    const engine = this.gameService.getEngine(roomCode);
    if (!engine) return;
    // El modo aleatorio guarda cada juego jugado en su propio juego.
    const byGame = engine.getStatsByGame?.() ?? [
      { gameId, stats: engine.getPlayerStats() },
    ];
    for (const entry of byGame) {
      const entries = entry.stats.flatMap((stats) => {
        const userId = this.playerService.getUserIdByPlayerId(stats.playerId);
        return userId ? [{ ...stats, userId }] : [];
      });
      void this.statsService.record(entry.gameId, entries);
    }
  }

  private getAdminRoom(client: Socket): Room | undefined {
    const session = this.playerService.getSession(client.id);
    if (!session?.roomCode) return undefined;
    const room = this.roomStore.getRoom(session.roomCode);
    if (!room || room.adminId !== session.playerId) return undefined;
    return room;
  }

  private sendSystemMessage(roomCode: string, text: string): void {
    const message: ChatMessage = {
      id: uuid(),
      type: 'system',
      message: text,
      timestamp: Date.now(),
      playerId: '',
      playerNickname: '',
      playerAvatarId: '',
    };
    this.roomStore.addChatMessage(roomCode, message);
    this.server.to(roomCode).emit('chat:message', message);
  }

  private broadcastGameState(roomCode: string): void {
    const engine = this.gameService.getEngine(roomCode);
    if (!engine) return;

    const sockets = this.server.sockets.adapter.rooms.get(roomCode);
    if (!sockets) return;

    for (const socketId of sockets) {
      const session = this.playerService.getSession(socketId);
      if (!session?.playerId) continue;

      const socket = this.server.sockets.sockets.get(socketId);
      socket?.emit(
        'game:state-update',
        engine.getStateForPlayer(session.playerId),
      );
    }
  }
}
