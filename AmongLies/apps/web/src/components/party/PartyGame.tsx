"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { GameAction, PartyView, Room } from "@amonglies/shared";
import { Avatar, Button } from "@/components/ui";
import { PauseOverlay } from "@/components/game/PauseOverlay";
import { GameChat } from "@/components/game/GameChat";
import { ScoreBoard } from "@/components/deduction/ScoreBoard";
import { ReportDialog, type ReportTarget } from "@/components/moderation/ReportDialog";
import { useTranslation } from "@/hooks/useTranslation";
import { useCountdown } from "@/hooks/useCountdown";
import { playSfx } from "@/lib/sound";

interface Props {
  gameState: PartyView;
  sendAction: (action: GameAction) => void;
  room: Room;
  myId: string;
  /** Sin esto no se muestra "Volver al lobby" (p. ej. dentro del modo aleatorio). */
  onBackToLobby?: () => void;
  /** Pantalla de las fases propias del juego. */
  renderPhase: (phase: string) => ReactNode;
  /** Resultado de la ronda (se muestra arriba de los puntos). */
  roundResult?: ReactNode;
}

/**
 * Pantalla común de los juegos de rondas: encabezado, pausa, chat, la pantalla
 * de puntos de cada ronda y el podio final. Cada juego aporta sus fases.
 */
export function PartyGame({ gameState, sendAction, room, myId, onBackToLobby, renderPhase, roundResult }: Props) {
  const { t } = useTranslation();
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  usePartySounds(gameState, myId);

  const content = (() => {
    switch (gameState.phase) {
      case "round-end":
        return (
          <RoundEnd gameState={gameState} room={room} myId={myId} sendAction={sendAction}>
            {roundResult}
          </RoundEnd>
        );
      case "game-end":
        return (
          <PartyGameEnd gameState={gameState} room={room} onBackToLobby={onBackToLobby}>
            {roundResult}
          </PartyGameEnd>
        );
      default:
        return renderPhase(gameState.phase);
    }
  })();

  return (
    <div className="flex-1 flex overflow-hidden h-full relative">
      {gameState.paused && <PauseOverlay room={room} myId={myId} />}

      <div className="flex-1 flex flex-col overflow-y-auto px-4 py-4 min-w-0">
        <div className="flex items-center justify-between mb-2 max-w-2xl mx-auto w-full">
          <span className="text-text-muted text-sm font-display">
            {t("party.round_label", { round: gameState.round, total: gameState.totalRounds })}
          </span>
          <button
            type="button"
            onClick={() => setReportOpen((o) => !o)}
            className="ml-auto text-xs text-text-muted hover:text-danger cursor-pointer"
            aria-expanded={reportOpen}
          >
            ⚑ {t("report.action")}
          </button>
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

        <div className="w-full max-w-2xl mx-auto">{content}</div>
      </div>

      {gameState.phase !== "game-end" && <GameChat myId={myId} />}
    </div>
  );
}

/** Contador de la fase actual. */
export function PhaseTimer({ gameState }: { gameState: PartyView }) {
  const seconds = useCountdown(gameState.timeLeftMs, gameState.paused);
  if (seconds === null) return null;
  return (
    <span
      role="timer"
      className={`font-mono text-lg font-bold ${seconds <= 10 ? "text-danger" : "text-warning"}`}
    >
      {seconds}s
    </span>
  );
}

function RoundEnd({
  gameState,
  room,
  myId,
  sendAction,
  children,
}: {
  gameState: PartyView;
  room: Room;
  myId: string;
  sendAction: (action: GameAction) => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const continued = gameState.continueVotes.includes(myId);
  const isLast = gameState.round >= gameState.totalRounds;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pb-24">
      {children}
      <ScoreBoard room={room} scores={gameState.scores} gained={gameState.roundPoints} />
      <div className="flex items-center justify-center gap-3">
        <Button onClick={() => sendAction({ type: "continue" })} disabled={continued}>
          {isLast ? t("party.see_final") : t("party.next_round")}
        </Button>
        <span className="text-xs text-text-muted">
          {t("party.continue_count", { n: gameState.continueVotes.length, total: room.players.length })}
        </span>
        <PhaseTimer gameState={gameState} />
      </div>
    </motion.div>
  );
}

function PartyGameEnd({
  gameState,
  room,
  onBackToLobby,
  children,
}: {
  gameState: PartyView;
  room: Room;
  /** Sin esto no se muestra "Volver al lobby" (p. ej. dentro del modo aleatorio). */
  onBackToLobby?: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const ranking = room.players
    .map((p) => ({ player: p, points: gameState.scores[p.id] ?? 0 }))
    .sort((a, b) => b.points - a.points);
  const winner = ranking[0];
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-5 pb-8">
      <div className="rounded-3xl p-8 border-2 bg-success/10 border-success">
        <div className="text-6xl mb-3">🏆</div>
        <h2 className="font-display text-3xl font-black mb-1">
          {winner ? t("party.winner", { name: winner.player.nickname }) : t("game.impostor.game_over")}
        </h2>
        <p className="text-text-secondary text-sm">{t("game.impostor.game_over")}</p>
      </div>
      {children}
      <ScoreBoard room={room} scores={gameState.scores} podium />
      {onBackToLobby && (
        <Button size="lg" className="w-full" onClick={onBackToLobby}>
          {t("game.impostor.back_to_lobby")}
        </Button>
      )}
    </motion.div>
  );
}

/** Sonidos: resultado de la ronda y, al final, victoria si saliste primero. */
function usePartySounds(gameState: PartyView, myId: string) {
  const prevPhase = useRef<string | null>(null);
  useEffect(() => {
    const before = prevPhase.current;
    prevPhase.current = gameState.phase;
    if (!before || before === gameState.phase) return;
    if (gameState.phase === "round-end") playSfx("reveal");
    if (gameState.phase === "game-end") {
      const best = Math.max(0, ...Object.values(gameState.scores));
      playSfx((gameState.scores[myId] ?? 0) === best ? "win" : "lose");
    }
  }, [gameState.phase, gameState.scores, myId]);
}
