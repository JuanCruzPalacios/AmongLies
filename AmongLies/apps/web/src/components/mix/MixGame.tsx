"use client";

import { motion } from "framer-motion";
import { getGameDefinition, type GameAction, type MixPlayerView, type Room } from "@amonglies/shared";
import { Button } from "@/components/ui";
import { GameScreen } from "@/components/game/GameScreen";
import { GameChat } from "@/components/game/GameChat";
import { PauseOverlay } from "@/components/game/PauseOverlay";
import { ScoreBoard } from "@/components/deduction/ScoreBoard";
import { useCountdown } from "@/hooks/useCountdown";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
  gameState: MixPlayerView;
  sendAction: (action: GameAction) => void;
  room: Room;
  myId: string;
  onBackToLobby?: () => void;
}

/** Modo aleatorio: el juego sorteado, el marcador general entre juegos y el podio final. */
export function MixGame({ gameState, sendAction, room, myId, onBackToLobby }: Props) {
  const { t, locale } = useTranslation();
  const game = gameState.currentGameId ? getGameDefinition(gameState.currentGameId) : undefined;
  const gameLabel = game ? `${game.emoji} ${game.name[locale]}` : "";

  if (gameState.phase === "playing" && gameState.current) {
    return (
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="mx-4 mb-1 text-center text-xs text-text-muted font-display">
          🎲 {t("mix.banner", { n: gameState.gameNumber, total: gameState.totalGames, game: gameLabel })}
        </div>
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Dentro del modo aleatorio no se vuelve al lobby al terminar cada juego. */}
          <GameScreen gameState={gameState.current} sendAction={sendAction} room={room} myId={myId} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex overflow-hidden h-full relative">
      {gameState.paused && <PauseOverlay room={room} myId={myId} />}
      <div className="flex-1 flex flex-col overflow-y-auto px-4 py-4 min-w-0">
        <div className="w-full max-w-2xl mx-auto">
          {gameState.phase === "game-end" ? (
            <MixEnd gameState={gameState} room={room} onBackToLobby={onBackToLobby} />
          ) : (
            <Intermission gameState={gameState} room={room} myId={myId} sendAction={sendAction} gameLabel={gameLabel} />
          )}
        </div>
      </div>
      {gameState.phase !== "game-end" && <GameChat myId={myId} />}
    </div>
  );
}

function Intermission({
  gameState,
  room,
  myId,
  sendAction,
  gameLabel,
}: {
  gameState: MixPlayerView;
  room: Room;
  myId: string;
  sendAction: (action: GameAction) => void;
  gameLabel: string;
}) {
  const { t } = useTranslation();
  const seconds = useCountdown(gameState.timeLeftMs, gameState.paused);
  const continued = gameState.continueVotes.includes(myId);
  const isLast = gameState.gameNumber >= gameState.totalGames;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pb-24">
      <div className="text-center space-y-1">
        <p className="text-xs text-text-muted uppercase tracking-widest">🎲 {t("mix.title")}</p>
        <h2 className="font-display text-2xl font-bold">
          {t("mix.game_over", { n: gameState.gameNumber, total: gameState.totalGames })}
        </h2>
        <p className="text-sm text-text-secondary">{gameLabel}</p>
      </div>
      <ScoreBoard room={room} scores={gameState.scores} gained={gameState.lastGamePoints} />
      <div className="flex items-center justify-center gap-3">
        <Button onClick={() => sendAction({ type: "mix-continue" })} disabled={continued}>
          {isLast ? t("party.see_final") : t("mix.next_game")}
        </Button>
        <span className="text-xs text-text-muted">
          {t("party.continue_count", { n: gameState.continueVotes.length, total: room.players.length })}
        </span>
        {seconds !== null && <span role="timer" className="font-mono text-lg font-bold text-warning">{seconds}s</span>}
      </div>
    </motion.div>
  );
}

function MixEnd({ gameState, room, onBackToLobby }: { gameState: MixPlayerView; room: Room; onBackToLobby?: () => void }) {
  const { t } = useTranslation();
  const winner = room.players
    .map((p) => ({ player: p, points: gameState.scores[p.id] ?? 0 }))
    .sort((a, b) => b.points - a.points)[0];
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-5 pb-8">
      <div className="rounded-3xl p-8 border-2 bg-success/10 border-success">
        <div className="text-6xl mb-3">🏆</div>
        <h2 className="font-display text-3xl font-black mb-1">
          {winner ? t("party.winner", { name: winner.player.nickname }) : t("game.impostor.game_over")}
        </h2>
        <p className="text-text-secondary text-sm">{t("mix.final", { n: gameState.totalGames })}</p>
      </div>
      <ScoreBoard room={room} scores={gameState.scores} podium />
      {onBackToLobby && (
        <Button size="lg" className="w-full" onClick={onBackToLobby}>
          {t("game.impostor.back_to_lobby")}
        </Button>
      )}
    </motion.div>
  );
}
