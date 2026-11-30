"use client";

import type { Room } from "@amonglies/shared";
import { useTranslation } from "@/hooks/useTranslation";

/** De dónde sale un ajuste. */
export type SettingSource = "auto" | "remembered" | "manual";

export function settingSource(room: Room, key: string): SettingSource {
  const meta = room.gameSettingsMeta;
  if (meta?.manual.includes(key)) return "manual";
  if (meta?.remembered.includes(key)) return "remembered";
  return "auto";
}

/**
 * Encabezado del ajuste inteligente: para cuántos jugadores está calculado y,
 * si el admin tiene cuenta, que se está usando lo de la última vez.
 */
export function SmartSettingsHeader({
  room,
  players,
  isAdmin,
  onResetAll,
}: {
  room: Room;
  /** Para cuántos jugadores está calculado (puede ser el mínimo del juego). */
  players: number;
  isAdmin: boolean;
  /** Si hay algo cambiado o recordado, vuelve todo al ajuste inteligente. */
  onResetAll?: () => void;
}) {
  const { t } = useTranslation();
  const inRoom = room.players.length;
  const meta = room.gameSettingsMeta;
  const remembered = meta?.remembered.length ?? 0;
  const changed = (meta?.manual.length ?? 0) + remembered;
  const adminIsGuest = room.players.find((p) => p.id === room.adminId)?.isGuest ?? true;

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm space-y-1" data-testid="smart-settings">
      <p className="font-semibold">
        ✨ {inRoom < players ? t("mix.smart.title_min", { n: players }) : t("mix.smart.title", { n: players })}
      </p>
      <p className="text-text-secondary text-xs">{t("smart.hint")}</p>
      {remembered > 0 && <p className="text-xs text-accent">🕘 {t("smart.remembered", { n: inRoom })}</p>}
      {adminIsGuest ? (
        isAdmin && <p className="text-xs text-text-muted">{t("smart.guest")}</p>
      ) : (
        <p className="text-xs text-text-muted">{t("smart.memory", { n: inRoom })}</p>
      )}
      {isAdmin && onResetAll && changed > 0 && (
        <button onClick={onResetAll} className="text-xs text-primary underline cursor-pointer">
          {t("mix.smart.reset_all")}
        </button>
      )}
    </div>
  );
}

/** "auto", "como la última vez" o "cambiado", con el botón para volver al inteligente. */
export function SettingSourceTag({
  source,
  isAdmin,
  onReset,
}: {
  source: SettingSource;
  isAdmin: boolean;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  if (source === "auto") return <span className="text-[11px] text-text-muted">{t("mix.auto").toLowerCase()}</span>;
  return (
    <span className="flex items-center gap-2">
      <span className={`text-[11px] ${source === "remembered" ? "text-accent" : "text-primary"}`}>
        {source === "remembered" ? `🕘 ${t("smart.last_time")}` : t("smart.changed")}
      </span>
      {isAdmin && (
        <button onClick={onReset} className="text-[11px] text-primary underline cursor-pointer">
          {t("mix.back_to_auto")}
        </button>
      )}
    </span>
  );
}
