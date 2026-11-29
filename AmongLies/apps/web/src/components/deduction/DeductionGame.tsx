"use client";

import { useState, type ReactNode } from "react";
import type { DeductionView, Room, GameAction } from "@amonglies/shared";
import { Discussion } from "./Discussion";
import { Voting } from "./Voting";
import { VoteResults } from "./VoteResults";
import { GameEnd } from "./GameEnd";
import { PartidaEnd } from "./PartidaEnd";
import { Avatar } from "@/components/ui";
import { PauseOverlay } from "@/components/game/PauseOverlay";
import { GameChat } from "@/components/game/GameChat";
import { ReportDialog, type ReportTarget } from "@/components/moderation/ReportDialog";
import { useTranslation } from "@/hooks/useTranslation";
import { useGameSounds } from "@/hooks/useGameSounds";

interface Props {
  gameState: DeductionView;
  sendAction: (action: GameAction) => void;
  room: Room;
  myId: string;
  /** Sin esto no se muestra "Volver al lobby" (p. ej. dentro del modo aleatorio). */
  onBackToLobby?: () => void;
  /** Pantalla de las fases propias del juego (revelación, turnos…). */
  renderActivity: (phase: string) => ReactNode;
  /** Resumen de la ronda que se muestra en la discusión (pistas, tiempos…). */
  summary?: ReactNode;
  /** Se muestra también durante la votación (p. ej. el dibujo). */
  showSummaryWhileVoting?: boolean;
  /** Arriba de los resultados de fin de partida y de juego (p. ej. el dibujo terminado). */
  endSummary?: ReactNode;
}

/**
 * Pantalla común de la familia Impostor: chat, eliminados, pausa y las fases
 * de discusión, votación y resultados. Cada juego aporta su actividad.
 */
export function DeductionGame({
  gameState,
  sendAction,
  room,
  myId,
  onBackToLobby,
  renderActivity,
  summary,
  showSummaryWhileVoting = false,
  endSummary,
}: Props) {
  const { t } = useTranslation();
  useGameSounds(gameState, myId);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  const isEliminated = gameState.eliminatedPlayerIds?.includes(myId) ?? false;
  const hideChat = gameState.phase === "game-end";

  const phaseContent = (() => {
    switch (gameState.phase) {
      case "discussion":
        return <Discussion gameState={gameState} room={room} sendAction={sendAction} myId={myId} summary={summary} />;
      case "voting":
        return (
          <>
            {showSummaryWhileVoting && <div className="mb-4">{summary}</div>}
            <Voting gameState={gameState} sendAction={sendAction} room={room} myId={myId} />
          </>
        );
      case "vote-results":
        return <VoteResults gameState={gameState} room={room} />;
      case "partida-end":
        return (
          <>
            {endSummary && <div className="mb-4">{endSummary}</div>}
            <PartidaEnd gameState={gameState} room={room} sendAction={sendAction} myId={myId} />
          </>
        );
      case "game-end":
        return (
          <>
            {endSummary && <div className="mb-4">{endSummary}</div>}
            <GameEnd gameState={gameState} room={room} onBackToLobby={onBackToLobby} />
          </>
        );
      default:
        return renderActivity(gameState.phase);
    }
  })();

  return (
    <div className="flex-1 flex overflow-hidden h-full relative">
      {gameState.paused && <PauseOverlay room={room} myId={myId} />}

      {/* Main content */}
      <div className="flex-1 flex flex-col overflow-y-auto px-4 py-4 min-w-0">
        {/* Header bar */}
        <div className="flex items-center justify-between mb-2 max-w-2xl mx-auto w-full">
          <span className="text-text-muted text-sm font-display">
            {t("game.impostor.partida_label", {
              partida: gameState.partida,
              total: gameState.totalPartidas,
              ronda: gameState.roundWithinPartida,
            })}
          </span>
          <button
            type="button"
            onClick={() => setReportOpen((o) => !o)}
            className="ml-auto mr-2 text-xs text-text-muted hover:text-danger cursor-pointer"
            aria-expanded={reportOpen}
          >
            ⚑ {t("report.action")}
          </button>
          {gameState.isImpostor && gameState.phase !== "game-end" && (
            <span className="bg-accent/20 border border-accent/50 text-accent text-xs font-bold px-3 py-1 rounded-full font-display tracking-wide">
              🕵️ IMPOSTOR
            </span>
          )}
        </div>

        {reportOpen && (
          <div className="max-w-2xl mx-auto w-full mb-3 flex flex-wrap gap-2 items-center bg-bg-surface border border-border rounded-xl p-2">
            <span className="text-xs text-text-muted">{t("report.who")}</span>
            {room.players
              .filter((p) => p.id !== myId)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setReportOpen(false);
                    setReportTarget({ kind: "player", playerId: p.id, name: p.nickname });
                  }}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-bg-surface-light text-xs cursor-pointer hover:text-danger"
                >
                  <Avatar avatarId={p.avatarId} size="sm" /> {p.nickname}
                </button>
              ))}
          </div>
        )}
        <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />

        {/* Eliminated strip — mobile only */}
        <EliminatedStrip gameState={gameState} room={room} className="lg:hidden mb-3 max-w-2xl mx-auto w-full" />

        <div className="w-full max-w-2xl mx-auto">
          {phaseContent}
        </div>
      </div>

      {!hideChat && (
        <GameChat
          myId={myId}
          canChat={!isEliminated}
          desktopTop={<EliminatedStrip gameState={gameState} room={room} className="mx-3 mt-2 shrink-0" />}
        />
      )}
    </div>
  );
}

// ── Eliminated strip ────────────────────────────────────────────────────────

function EliminatedStrip({
  gameState,
  room,
  className = "",
}: {
  gameState: DeductionView;
  room: Room;
  className?: string;
}) {
  const { t } = useTranslation();
  const eliminated = (gameState.eliminatedPlayerIds ?? [])
    .map((id) => room.players.find((p) => p.id === id))
    .filter(Boolean);

  if (eliminated.length === 0) return null;

  return (
    <div className={className}>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-text-muted text-xs opacity-60 shrink-0">👻</span>
        {eliminated.map((p) => (
          <div key={p!.id} className="flex items-center gap-1 opacity-50" title={t("game.eliminated.player_title", { name: p!.nickname })}>
            <Avatar avatarId={p!.avatarId} size="sm" />
            <span className="text-xs text-text-muted line-through leading-none hidden sm:inline lg:hidden xl:inline">
              {p!.nickname}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
