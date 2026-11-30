import type {
  GameDefinition,
  GameSettingsMeta,
  GameSettingsValues,
  Locale,
  WordList,
} from '@amonglies/shared';
import { layerSettings, smartBase } from '@amonglies/shared';
import {
  WORD_LISTS_KEY,
  getDefaultGameSettings,
  sanitizeGameSettings,
} from './settings.js';
import type { SettingsMemories } from '../stats/settings-memory.service.js';

/**
 * Los ajustes del juego elegido en una sala, en tres capas: el ajuste
 * inteligente para los jugadores que hay, lo que el admin usó la última vez
 * con esa cantidad (si tiene cuenta) y lo que cambió en este lobby.
 */
export class LobbySettings {
  /** Lo cambiado en este lobby (`null` = volver al inteligente). */
  private manual: GameSettingsValues = {};
  private memories: SettingsMemories = {};
  /** De quién y de qué juego son los recuerdos cargados. */
  private memoryKey: string | null = null;

  constructor(private def: GameDefinition) {}

  get game(): GameDefinition {
    return this.def;
  }

  /** Otro juego: se empieza de cero. */
  select(def: GameDefinition): void {
    this.def = def;
    this.manual = {};
    this.memories = {};
    this.memoryKey = null;
  }

  /** Cambios del admin, validados contra el schema (las claves con `null` vuelven al inteligente). */
  applyInput(input: unknown, locale: Locale, customLists: WordList[]): void {
    const next = sanitizeGameSettings(
      this.def,
      input,
      this.manual,
      locale,
      customLists,
    );
    if (typeof input === 'object' && input !== null) {
      for (const [key, value] of Object.entries(
        input as Record<string, unknown>,
      ))
        if (
          value === null &&
          this.def.settingsSchema.some((s) => s.key === key)
        )
          next[key] = null;
    }
    this.manual = next;
  }

  /** Al cambiar el idioma de la sala, las listas vuelven a las del idioma nuevo. */
  resetWordLists(): void {
    delete this.manual[WORD_LISTS_KEY];
  }

  needsMemory(key: string | null): boolean {
    return key !== this.memoryKey;
  }

  setMemories(key: string | null, memories: SettingsMemories): void {
    this.memoryKey = key;
    this.memories = memories;
  }

  remember(players: number, values: GameSettingsValues): void {
    if (Object.keys(values).length === 0) delete this.memories[players];
    else this.memories[players] = values;
  }

  resolve(
    players: number,
    locale: Locale,
  ): { values: GameSettingsValues; meta: GameSettingsMeta } {
    const base = { ...smartBase(this.def, players) };
    if (this.def.usesWordLists)
      base[WORD_LISTS_KEY] = getDefaultGameSettings(this.def, locale)[
        WORD_LISTS_KEY
      ];
    // Lo guardado se vuelve a validar: el schema pudo cambiar desde la última vez.
    const remembered = sanitizeGameSettings(
      this.def,
      this.memories[players] ?? {},
      {},
      locale,
    );
    delete remembered[WORD_LISTS_KEY];
    const layered = layerSettings(base, remembered, this.manual);
    return {
      values: layered.values,
      meta: { players, manual: layered.manual, remembered: layered.remembered },
    };
  }
}
