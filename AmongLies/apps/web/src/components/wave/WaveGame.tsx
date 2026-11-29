"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { GameAction, Room, WavePlayerView } from "@amonglies/shared";
import { Avatar, Button } from "@/components/ui";
import { PartyGame, PhaseTimer } from "@/components/party/PartyGame";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
  gameState: WavePlayerView;
  sendAction: (action: GameAction) => void;
  room: Room;
  myId: string;
  onBackToLobby?: () => void;
}

/** Onda: el psíquico da una pista sobre un punto secreto y cada uno marca su dial. */
export function WaveGame(props: Props) {
  const { gameState, sendAction, room, myId } = props;
  return (
    <PartyGame
      {...props}
      renderPhase={() => <Turn gameState={gameState} sendAction={sendAction} room={room} myId={myId} />}
    />
  );
}

/** Las franjas de puntos alrededor del punto secreto (4, 3 y 2 puntos). */
const BANDS = [
  { width: 19, className: "bg-primary/20" },
  { width: 9, className: "bg-primary/40" },
  { width: 4, className: "bg-primary/80" },
];

function Scale({
  left,
  right,
  target,
  children,
}: {
  left: string;
  right: string;
  target: number | null;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm font-semibold">
        <span>← {left}</span>
        <span>{right} →</span>
      </div>
      <div className="relative h-12 rounded-xl bg-gradient-to-r from-sky-500/30 via-bg-surface-light to-rose-500/30 border border-border overflow-hidden">
        {target !== null &&
          BANDS.map((b) => (
            <div
              key={b.width}
              className={`absolute top-0 bottom-0 ${b.className}`}
              style={{ left: `${Math.max(0, target - b.width - 0.5)}%`, right: `${Math.max(0, 100 - target - b.width - 0.5)}%` }}
            />
          ))}
        {target !== null && (
          <div className="absolute top-0 bottom-0 w-0.5 bg-accent" style={{ left: `${target}%` }} data-testid="wave-target" />
        )}
        {children}
      </div>
    </div>
  );
}

function Marker({ value, label, avatarId }: { value: number; label: string; avatarId?: string }) {
  return (
    <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center" style={{ left: `${value}%` }} title={label}>
      {avatarId ? <Avatar avatarId={avatarId} size="sm" /> : <span className="block w-4 h-8 rounded bg-text-primary shadow" />}
    </div>
  );
}

function Turn({
  gameState,
  sendAction,
  room,
  myId,
}: {
  gameState: WavePlayerView;
  sendAction: (a: GameAction) => void;
  room: Room;
  myId: string;
}) {
  const { t } = useTranslation();
  const [clue, setClue] = useState("");
  const [guess, setGuess] = useState(50);
  const { phase, scale, reveal } = gameState;
  const psychic = room.players.find((p) => p.id === gameState.psychicId);
  const isPsychic = gameState.psychicId === myId;
  const guessers = Math.max(0, room.players.length - 1);

  // Al cambiar de turno se reinician la pista y el dial.
  const turnKey = `${gameState.round}-${gameState.turnNumber}`;
  const [lastTurn, setLastTurn] = useState(turnKey);
  if (lastTurn !== turnKey) {
    setLastTurn(turnKey);
    setClue("");
    setGuess(50);
  }

  const shownGuess = gameState.myGuess ?? guess;

  return (
    <motion.div key={`${turnKey}-${phase}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 pb-24">
      <div className="text-center space-y-2">
        <p className="text-xs text-text-muted">{t("wave.turn", { n: gameState.turnNumber, total: gameState.totalTurns })}</p>
        {psychic && (
          <div className="flex items-center justify-center gap-2">
            <Avatar avatarId={psychic.avatarId} size="md" />
            <h2 className="font-display text-xl font-bold">
              {isPsychic ? t("wave.you_are_psychic") : t("wave.psychic_is", { name: psychic.nickname })}
            </h2>
          </div>
        )}
        <p className="text-sm text-text-secondary">
          {phase === "clue" && (isPsychic ? t("wave.give_clue_hint") : t("wave.wait_clue"))}
          {phase === "guessing" && (isPsychic ? t("wave.they_guess") : t("wave.guess_hint"))}
          {phase === "reveal" && t("wave.reveal")}
        </p>
      </div>

      {gameState.clue && (
        <p className="text-center">
          <span className="text-xs text-text-muted block">{t("wave.clue")}</span>
          <span className="font-display text-2xl font-bold" data-testid="wave-clue">“{gameState.clue}”</span>
        </p>
      )}

      {phase === "reveal" && reveal ? (
        <Scale left={scale.left} right={scale.right} target={reveal.target}>
          {Object.entries(reveal.guesses).map(([id, value]) => {
            const p = room.players.find((pl) => pl.id === id);
            return <Marker key={id} value={value} label={p?.nickname ?? ""} avatarId={p?.avatarId} />;
          })}
        </Scale>
      ) : (
        <Scale left={scale.left} right={scale.right} target={gameState.target}>
          {phase === "guessing" && !isPsychic && <Marker value={shownGuess} label={t("wave.your_dial")} />}
        </Scale>
      )}

      {phase === "guessing" && !isPsychic && (
        <div className="space-y-3">
          <input
            type="range"
            min={0}
            max={100}
            value={shownGuess}
            disabled={gameState.myGuess !== null}
            onChange={(e) => setGuess(Number(e.target.value))}
            aria-label={t("wave.your_dial")}
            className="w-full accent-primary"
          />
          <div className="flex items-center justify-center gap-4">
            {gameState.myGuess === null ? (
              <Button onClick={() => sendAction({ type: "set-guess", payload: guess })}>{t("wave.confirm")}</Button>
            ) : (
              <span className="text-sm text-text-secondary">{t("wave.confirmed")}</span>
            )}
          </div>
        </div>
      )}

      {phase === "clue" && isPsychic && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (clue.trim()) sendAction({ type: "give-clue", payload: clue.trim() });
          }}
        >
          <input
            value={clue}
            maxLength={40}
            onChange={(e) => setClue(e.target.value)}
            placeholder={t("wave.clue_placeholder")}
            aria-label={t("wave.clue")}
            className="flex-1 bg-bg-surface-light border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary"
          />
          <Button type="submit" disabled={!clue.trim()}>
            {t("wave.send_clue")}
          </Button>
        </form>
      )}

      {phase === "reveal" && reveal && (
        <ul className="space-y-1 text-sm">
          {room.players
            .filter((p) => p.id in reveal.points)
            .sort((a, b) => (reveal.points[b.id] ?? 0) - (reveal.points[a.id] ?? 0))
            .map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <Avatar avatarId={p.avatarId} size="sm" />
                <span className="flex-1">
                  {p.nickname}
                  {p.id === gameState.psychicId && <span className="text-xs text-text-muted"> ({t("wave.psychic")})</span>}
                  {p.id in reveal.guesses && <span className="text-xs text-text-muted"> · {reveal.guesses[p.id]}</span>}
                </span>
                <span className="font-bold">+{reveal.points[p.id]}</span>
              </li>
            ))}
          <li className="text-center text-xs text-text-muted pt-1">{t("wave.target_was", { n: reveal.target })}</li>
        </ul>
      )}

      <div className="flex items-center justify-center gap-4">
        {phase === "guessing" && (
          <span className="text-xs text-text-muted">{t("wave.guesses", { n: gameState.guessCount, total: guessers })}</span>
        )}
        <PhaseTimer gameState={gameState} />
      </div>
    </motion.div>
  );
}
