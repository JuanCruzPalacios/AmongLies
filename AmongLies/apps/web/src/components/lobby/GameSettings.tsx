"use client";

import { getGameDefinition, getWordListsForGame } from "@amonglies/shared";
import { useRoomStore } from "@/stores/roomStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useTranslation } from "@/hooks/useTranslation";
import { getSocket } from "@/lib/socket";
import { useAuthStore } from "@/stores/authStore";
import { PresetTools, useMyWorkshop } from "./WorkshopLobbyTools";
import { SettingControl } from "./SettingControl";
import { MixSettingsPanel } from "./MixSettingsPanel";
import { SettingSourceTag, SmartSettingsHeader, settingSource } from "./SmartSettings";

/** Muestra los ajustes guardados en la sala. Sólo el admin puede cambiarlos (el servidor los valida). */
export function GameSettings() {
  const { t, locale } = useTranslation();
  const room = useRoomStore((s) => s.room);
  const myId = usePlayerStore((s) => s.playerId);
  const user = useAuthStore((s) => s.user);
  const myWorkshop = useMyWorkshop();

  const game = room?.selectedGameId ? getGameDefinition(room.selectedGameId) : undefined;
  if (!room || !game) return null;

  const isAdmin = room.adminId === myId;
  const settings = room.gameSettings;
  const wordLists = getWordListsForGame(game, room.settings.locale);
  const selectedWordLists = (settings.selectedWordLists as string[] | undefined) ?? [];
  // Listas del workshop: las que ya tiene la sala y, para el admin, las de su colección.
  const roomLocale = room.settings.locale;
  const customLists = new Map(
    room.customWordLists
      .filter((l) => l.locale === roomLocale && (!game.drawableWordsOnly || l.drawable))
      .map((l) => [l.id, { id: l.id, title: l.title, wordCount: l.wordCount }]),
  );
  if (isAdmin) {
    for (const item of myWorkshop.items) {
      if (item.kind !== "word_list" || item.locale !== roomLocale || !("words" in item.content)) continue;
      if (game.drawableWordsOnly && !item.drawable) continue;
      if (!customLists.has(item.id)) customLists.set(item.id, { id: item.id, title: item.title, wordCount: item.content.words.length });
    }
  }
  // Los demás jugadores sólo ven las del workshop que están elegidas.
  const visibleCustom = [...customLists.values()].filter((l) => isAdmin || selectedWordLists.includes(l.id));

  function updateSetting(key: string, value: unknown) {
    if (isAdmin) getSocket().emit("game:update-settings", { [key]: value });
  }

  function toggleWordList(listId: string) {
    const next = selectedWordLists.includes(listId)
      ? selectedWordLists.filter((id) => id !== listId)
      : [...selectedWordLists, listId];
    if (next.length === 0) return;
    updateSetting("selectedWordLists", next);
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-display font-bold text-sm text-text-secondary mb-3 uppercase tracking-wider">
          {t("lobby.game_settings")}
        </h3>
        <div className="space-y-4">
          {isAdmin && user && (
            <PresetTools room={room} presets={myWorkshop.items} onSaved={myWorkshop.reload} />
          )}
          {game.kind === "mix" ? (
            <MixSettingsPanel
              room={room}
              isAdmin={isAdmin}
              onChange={(values) => isAdmin && getSocket().emit("game:update-settings", values)}
            />
          ) : (
            <>
            <SmartSettingsHeader
              room={room}
              players={Math.max(room.players.length, game.minPlayers)}
              isAdmin={isAdmin}
              onResetAll={() => {
                const meta = room.gameSettingsMeta;
                const keys = [...(meta?.manual ?? []), ...(meta?.remembered ?? [])];
                getSocket().emit("game:update-settings", Object.fromEntries(keys.map((k) => [k, null])));
              }}
            />
            {game.settingsSchema.map((schema) => (
              <div key={schema.key}>
                <div className="flex items-center gap-2 mb-1">
                  <label className="text-sm text-text-secondary flex-1">{schema.label[locale]}</label>
                  <SettingSourceTag
                    source={settingSource(room, schema.key)}
                    isAdmin={isAdmin}
                    onReset={() => updateSetting(schema.key, null)}
                  />
                </div>
                <SettingControl
                  schema={schema}
                  value={settings[schema.key] ?? schema.default}
                  onChange={(value) => updateSetting(schema.key, value)}
                  disabled={!isAdmin}
                  locale={locale}
                  ariaLabel={schema.label[locale]}
                />
              </div>
            ))}
            </>
          )}
        </div>
      </div>

      {game.usesWordLists && (
      <div>
        <h3 className="font-display font-bold text-sm text-text-secondary mb-3 uppercase tracking-wider">
          {t("lobby.word_lists")}
        </h3>
        {visibleCustom.length > 0 && (
          <>
            <p className="text-xs text-text-muted mb-2">{t("workshop.your_lists")}</p>
            <div className="grid grid-cols-2 gap-2 mb-3">
              {visibleCustom.map((wl) => {
                const isSelected = selectedWordLists.includes(wl.id);
                return (
                  <button
                    key={wl.id}
                    onClick={() => toggleWordList(wl.id)}
                    disabled={!isAdmin}
                    className={`px-3 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer text-left ${
                      isSelected
                        ? "bg-accent/15 text-accent border border-accent/40"
                        : "bg-bg-surface-light text-text-secondary border border-border hover:border-accent/30"
                    } disabled:cursor-not-allowed`}
                  >
                    <span className="block truncate">🧩 {wl.title}</span>
                    <span className="text-xs text-text-muted">{t("lobby.words", { n: wl.wordCount })}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          {wordLists.map((wl) => {
            const isSelected = selectedWordLists.includes(wl.id);
            return (
              <button
                key={wl.id}
                onClick={() => toggleWordList(wl.id)}
                disabled={!isAdmin}
                className={`px-3 py-2 rounded-xl text-sm font-medium transition-all cursor-pointer text-left ${
                  isSelected
                    ? "bg-primary/20 text-primary border border-primary/40"
                    : "bg-bg-surface-light text-text-secondary border border-border hover:border-primary/30"
                } disabled:cursor-not-allowed`}
              >
                <span className="block">{wl.category[locale]}</span>
                <span className="text-xs text-text-muted">{t("lobby.words", { n: wl.words.length })}</span>
              </button>
            );
          })}
        </div>
      </div>
      )}
    </div>
  );
}
