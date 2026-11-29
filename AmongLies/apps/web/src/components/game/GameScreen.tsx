"use client";

import type { GameAction, GameView, Room } from "@amonglies/shared";
import { ImpostorGame } from "@/components/impostor/ImpostorGame";
import { TimeGame } from "@/components/time/TimeGame";
import { DrawingGame } from "@/components/drawing/DrawingGame";
import { RankingGame } from "@/components/ranking/RankingGame";
import { TruthsGame } from "@/components/truths/TruthsGame";
import { WaveGame } from "@/components/wave/WaveGame";
import { ForeheadGame } from "@/components/forehead/ForeheadGame";
import { MixGame } from "@/components/mix/MixGame";

export interface GameScreenProps {
  gameState: GameView;
  sendAction: (action: GameAction) => void;
  room: Room;
  myId: string;
  /** Sin esto no se muestra "Volver al lobby" (p. ej. dentro del modo aleatorio). */
  onBackToLobby?: () => void;
}

/** La pantalla del juego que se está jugando. */
export function GameScreen({ gameState, ...common }: GameScreenProps) {
  switch (gameState.gameId) {
    case "impostor":
      return <ImpostorGame gameState={gameState} {...common} />;
    case "time":
      return <TimeGame gameState={gameState} {...common} />;
    case "drawing":
      return <DrawingGame gameState={gameState} {...common} />;
    case "ranking":
      return <RankingGame gameState={gameState} {...common} />;
    case "truths":
      return <TruthsGame gameState={gameState} {...common} />;
    case "wave":
      return <WaveGame gameState={gameState} {...common} />;
    case "forehead":
      return <ForeheadGame gameState={gameState} {...common} />;
    case "mix":
      return <MixGame gameState={gameState} {...common} />;
    default:
      return null;
  }
}
