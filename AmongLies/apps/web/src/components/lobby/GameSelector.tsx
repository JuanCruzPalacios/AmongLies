"use client";

import { GAME_MIX, MIX_GAMES, mixIncludeKey, type GameDefinition } from "@amonglies/shared";
import { motion } from "framer-motion";
import { Card } from "@/components/ui";
import { useRoomStore } from "@/stores/roomStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useTranslation } from "@/hooks/useTranslation";
import { getSocket } from "@/lib/socket";

export function GameSelector() {
  const { t, locale } = useTranslation();
  const room = useRoomStore((s) => s.room);
  const myId = usePlayerStore((s) => s.playerId);

  if (!room) return null;

  const isAdmin = room.adminId === myId;
  const mixSelected = room.selectedGameId === GAME_MIX.id;

  function handleSelect(gameId: string) {
    if (!isAdmin) return;
    getSocket().emit("game:select", { gameId });
  }

  // Con el modo aleatorio elegido se marcan los juegos que entran en el sorteo.
  const inPool = (id: string) => mixSelected && room.gameSettings[mixIncludeKey(id)] !== false;

  return (
    <div className="space-y-5">
      <h3 className="font-display font-bold text-sm text-text-secondary uppercase tracking-wider">
        {t("lobby.select_game")}
      </h3>

      {/* El modo aleatorio reúne a todos: va primero y destacado. */}
      <motion.button
        type="button"
        onClick={() => handleSelect(GAME_MIX.id)}
        whileHover={isAdmin ? { scale: 1.01, y: -2 } : undefined}
        aria-pressed={mixSelected}
        disabled={!isAdmin}
        data-testid="mix-card"
        className={`relative w-full text-left rounded-2xl p-[2px] bg-gradient-to-br from-primary via-accent to-amber-400 ${
          mixSelected ? "shadow-[0_0_35px_var(--color-primary-glow)]" : "opacity-95"
        } ${isAdmin ? "cursor-pointer" : "cursor-default"}`}
      >
        <div className={`rounded-[14px] p-5 ${mixSelected ? "bg-bg-surface/90" : "bg-bg-surface"}`}>
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 shrink-0 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center text-3xl shadow-lg">
              {GAME_MIX.emoji}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="font-display font-bold text-lg">{GAME_MIX.name[locale]}</h4>
                <span className="text-[10px] font-bold uppercase tracking-wider rounded-full px-2 py-0.5 bg-gradient-to-r from-primary to-accent text-white">
                  ✨ {t("mix.badge")}
                </span>
              </div>
              <p className="text-text-secondary text-sm">{GAME_MIX.description[locale]}</p>
              <p className="text-xs text-text-muted mt-1">{t("mix.card_hint")}</p>
              <div className="flex gap-1.5 mt-2 flex-wrap" aria-label={t("mix.pool")}>
                {MIX_GAMES.map((g) => (
                  <span
                    key={g.id}
                    title={g.name[locale]}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-base border ${
                      !mixSelected || inPool(g.id) ? "border-primary/40 bg-primary/10" : "border-border bg-bg-surface-light opacity-40"
                    }`}
                  >
                    {g.emoji}
                  </span>
                ))}
              </div>
            </div>
            {mixSelected && <div className="text-primary text-xl">✓</div>}
          </div>
        </div>
      </motion.button>

      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs text-text-muted uppercase tracking-wider">{t("lobby.or_one_game")}</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      {room.selectedGameId ? (
        // Con un juego elegido, la lista va compacta para que sus ajustes queden a mano.
        <div className="grid grid-cols-2 gap-2">
          {MIX_GAMES.map((game) => (
            <button
              key={game.id}
              type="button"
              onClick={() => handleSelect(game.id)}
              disabled={!isAdmin}
              aria-pressed={room.selectedGameId === game.id}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm cursor-pointer disabled:cursor-default ${
                room.selectedGameId === game.id
                  ? "border-primary bg-primary/10 shadow-[0_0_15px_var(--color-primary-glow)] font-semibold"
                  : "border-border bg-bg-surface hover:border-primary/50"
              }`}
            >
              <span className="text-lg">{game.emoji}</span>
              <span className="truncate flex-1">{game.name[locale]}</span>
              {room.selectedGameId === game.id && <span className="text-primary">✓</span>}
            </button>
          ))}
        </div>
      ) : (
      <div className="grid gap-3">
        {MIX_GAMES.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            selected={room.selectedGameId === game.id}
            isAdmin={isAdmin}
            onSelect={() => handleSelect(game.id)}
          />
        ))}
      </div>
      )}
    </div>
  );
}

function GameCard({
  game,
  selected,
  isAdmin,
  onSelect,
}: {
  game: GameDefinition;
  selected: boolean;
  isAdmin: boolean;
  onSelect: () => void;
}) {
  const { t, locale } = useTranslation();
  return (
    <Card
      hover={isAdmin}
      onClick={onSelect}
      className={`${selected ? "border-primary bg-primary/10 shadow-[0_0_20px_var(--color-primary-glow)]" : ""} ${
        !isAdmin ? "cursor-default" : ""
      }`}
    >
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-accent/20 flex items-center justify-center text-2xl">{game.emoji}</div>
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-display font-bold">{game.name[locale]}</h4>
            <span className="text-[10px] uppercase tracking-wider text-text-muted border border-border rounded px-1.5 py-0.5">
              {t(`lobby.kind.${game.kind}`)}
            </span>
          </div>
          <p className="text-text-secondary text-sm">{game.description[locale]}</p>
          <div className="flex gap-2 mt-1">
            <span className="text-xs text-text-muted">{t("lobby.players_min", { min: game.minPlayers })}</span>
            <span className="text-xs text-text-muted">
              {game.supportedModes.map((m) => t(`lobby.mode.${m}`)).join(" / ")}
            </span>
          </div>
        </div>
        {selected && <div className="text-primary text-xl">✓</div>}
      </div>
    </Card>
  );
}
