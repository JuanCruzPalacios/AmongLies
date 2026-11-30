import type { GameSettingsMeta } from '../settings/layers';
import type { Locale } from './common';
import type { Player } from './player';
import type { ChatMessage } from './chat';
import type { GameId, GameSettingsValues } from './game';

export type RoomState = 'lobby' | 'playing' | 'finished';

export interface RoomSettings {
  maxPlayers: number;
  isPrivate: boolean;
  locale: Locale;
}

export interface Room {
  id: string;
  code: string;
  adminId: string;
  players: Player[];
  state: RoomState;
  settings: RoomSettings;
  selectedGameId: GameId | null;
  /** Ajustes del juego elegido, validados por el servidor. */
  gameSettings: GameSettingsValues;
  /** De dónde sale cada ajuste: inteligente, de la última vez o cambiado en el lobby. */
  gameSettingsMeta?: GameSettingsMeta;
  chat: ChatMessage[];
  createdAt: number;
  /** Listas del workshop que el admin sumó a la sala (sin las palabras). */
  customWordLists: CustomWordListSummary[];
}

export interface CustomWordListSummary {
  id: string;
  title: string;
  locale: Locale;
  drawable: boolean;
  wordCount: number;
}

/** Lo que se ve de una sala pública en el listado (nada del chat ni de los ajustes). */
export interface RoomPublicView {
  code: string;
  playerCount: number;
  /** 0 = sin límite. */
  maxPlayers: number;
  state: RoomState;
  selectedGameId: GameId | null;
  locale: Locale;
  adminNickname: string;
  adminAvatarId: string;
  createdAt: number;
}
