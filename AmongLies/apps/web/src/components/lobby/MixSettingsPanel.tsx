"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  GAME_MIX,
  MIX_GAMES,
  MIX_HIGHLIGHTS,
  MIX_LOCKED_KEYS,
  autoMixSettings,
  mixIncludeKey,
  mixManualSettings,
  mixOverrideKey,
  resolveMixGameSettings,
  type GameDefinition,
  type GameSettingsValues,
  type Room,
} from "@amonglies/shared";
import { useTranslation } from "@/hooks/useTranslation";
import { SettingControl } from "./SettingControl";

interface Props {
  room: Room;
  isAdmin: boolean;
  onChange: (values: Record<string, unknown>) => void;
}

/**
 * Ajustes del modo aleatorio: cuántos juegos, cuáles entran en el sorteo y,
 * para cada uno, los ajustes con los que se va a jugar. Por defecto se
 * calculan solos según cuántos jugadores hay; cualquiera se puede cambiar.
 */
export function MixSettingsPanel({ room, isAdmin, onChange }: Props) {
  const { t, locale } = useTranslation();
  const settings = room.gameSettings;
  const inRoom = room.players.length;
  // Hasta que estén los mínimos para empezar, se muestra lo pensado para ese mínimo.
  const players = Math.max(inRoom, GAME_MIX.minPlayers);
  const gamesSchema = GAME_MIX.settingsSchema.find((s) => s.key === "games")!;
  const included = MIX_GAMES.filter((g) => settings[mixIncludeKey(g.id)] !== false);
  const anyManual = MIX_GAMES.some((g) => Object.keys(mixManualSettings(g.id, settings)).length > 0);

  function resetAll() {
    const values: Record<string, unknown> = {};
    for (const g of MIX_GAMES) for (const key of Object.keys(mixManualSettings(g.id, settings))) values[mixOverrideKey(g.id, key)] = null;
    onChange(values);
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="text-sm text-text-secondary block mb-1">{gamesSchema.label[locale]}</label>
        <SettingControl
          schema={gamesSchema}
          value={settings.games ?? gamesSchema.default}
          onChange={(value) => onChange({ games: value })}
          disabled={!isAdmin}
          locale={locale}
          ariaLabel={gamesSchema.label[locale]}
        />
      </div>

      <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm space-y-1">
        <p className="font-semibold">✨ {inRoom < GAME_MIX.minPlayers ? t("mix.smart.title_min", { n: players }) : t("mix.smart.title", { n: players })}</p>
        <p className="text-text-secondary text-xs">{t("mix.smart.hint")}</p>
        {isAdmin && anyManual && (
          <button onClick={resetAll} className="text-xs text-primary underline cursor-pointer">
            {t("mix.smart.reset_all")}
          </button>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h4 className="text-sm font-semibold text-text-secondary">{t("mix.pool")}</h4>
          <span className="text-xs text-text-muted">{t("mix.pool_count", { n: included.length, total: MIX_GAMES.length })}</span>
        </div>
        {included.length === 0 && <p className="text-xs text-accent">{t("mix.error.no_games")}</p>}
        {MIX_GAMES.map((game) => (
          <GameRow key={game.id} game={game} settings={settings} players={players} isAdmin={isAdmin} onChange={onChange} />
        ))}
      </div>
    </div>
  );
}

function GameRow({
  game,
  settings,
  players,
  isAdmin,
  onChange,
}: {
  game: GameDefinition;
  settings: GameSettingsValues;
  players: number;
  isAdmin: boolean;
  onChange: (values: Record<string, unknown>) => void;
}) {
  const { t, locale } = useTranslation();
  const [open, setOpen] = useState(false);
  const enabled = settings[mixIncludeKey(game.id)] !== false;
  const manual = mixManualSettings(game.id, settings);
  const manualCount = Object.keys(manual).length;
  const auto = autoMixSettings(game, players);
  const effective = resolveMixGameSettings(game, settings, players);
  const editable = game.settingsSchema.filter((s) => !MIX_LOCKED_KEYS.includes(s.key));
  const name = `${game.emoji} ${game.name[locale]}`;
  const tooFew = players < game.minPlayers;

  return (
    <div className={`rounded-xl border transition-colors ${enabled ? "border-border bg-bg-surface" : "border-border/50 bg-bg-surface/40 opacity-60"}`}>
      <div className="flex items-center gap-3 px-3 py-2.5">
        <SettingControl
          schema={{ key: mixIncludeKey(game.id), label: game.name, type: "boolean", default: true }}
          value={enabled}
          onChange={(value) => onChange({ [mixIncludeKey(game.id)]: value })}
          disabled={!isAdmin}
          locale={locale}
          ariaLabel={name}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm">{name}</span>
            <span
              className={`text-[10px] font-bold uppercase tracking-wider rounded px-1.5 py-0.5 ${
                manualCount > 0 ? "bg-accent/15 text-accent" : "bg-primary/15 text-primary"
              }`}
            >
              {manualCount > 0 ? t("mix.custom", { n: manualCount }) : t("mix.auto")}
            </span>
          </div>
          <p className="text-xs text-text-muted truncate">
            {tooFew ? t("mix.too_few", { n: game.minPlayers }) : summary(game, effective, t)}
          </p>
        </div>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={t("mix.adjust_game", { game: game.name[locale] })}
          className="text-xs px-2.5 py-1.5 rounded-lg border border-border bg-bg-surface-light hover:border-primary/50 cursor-pointer shrink-0"
        >
          {t("mix.adjust")} {open ? "▴" : "▾"}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border px-3 py-3 space-y-3">
              {editable.map((schema) => {
                const key = mixOverrideKey(game.id, schema.key);
                const isManual = schema.key in manual;
                return (
                  <div key={schema.key}>
                    <div className="flex items-center gap-2 mb-1">
                      <label className="text-xs text-text-secondary flex-1">{schema.label[locale]}</label>
                      {isManual ? (
                        isAdmin && (
                          <button
                            onClick={() => onChange({ [key]: null })}
                            className="text-[11px] text-primary underline cursor-pointer"
                            title={t("mix.auto_value", { value: formatValue(schema, auto[schema.key], locale) })}
                          >
                            {t("mix.back_to_auto")}
                          </button>
                        )
                      ) : (
                        <span className="text-[11px] text-text-muted">{t("mix.auto").toLowerCase()}</span>
                      )}
                    </div>
                    <SettingControl
                      schema={schema}
                      value={effective[schema.key]}
                      onChange={(value) => onChange({ [key]: value })}
                      disabled={!isAdmin}
                      locale={locale}
                      ariaLabel={`${game.name[locale]}: ${schema.label[locale]}`}
                    />
                  </div>
                );
              })}
              {isAdmin && manualCount > 0 && (
                <button
                  onClick={() => onChange(Object.fromEntries(Object.keys(manual).map((k) => [mixOverrideKey(game.id, k), null])))}
                  className="text-xs text-primary underline cursor-pointer"
                >
                  {t("mix.reset_game")}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function formatValue(schema: GameDefinition["settingsSchema"][number], value: unknown, locale: "es" | "en"): string {
  if (schema.type === "select") return schema.options?.find((o) => o.value === value)?.label[locale] ?? String(value);
  if (schema.type === "boolean") return value ? "✓" : "✗";
  if (value === 0 && schema.zeroLabel) return schema.zeroLabel[locale];
  return String(value);
}

type T = (key: string, params?: Record<string, string | number>) => string;

/** Una línea con lo más importante: "2 impostores · hasta 3 rondas · 100 s de discusión". */
function summary(game: GameDefinition, settings: GameSettingsValues, t: T): string {
  return (MIX_HIGHLIGHTS[game.id] ?? [])
    .map((key) => {
      const value = settings[key];
      if (typeof value === "number") {
        if (value === 0) return t(`mix.hl.${key}.zero`);
        return t(`mix.hl.${key}.${value === 1 ? "one" : "other"}`, { n: value });
      }
      return t(`mix.hl.${key}.${String(value)}`);
    })
    .join(" · ");
}
