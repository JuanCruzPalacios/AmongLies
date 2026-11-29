"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { GameAction, Room, TruthsPlayerView } from "@amonglies/shared";
import { Avatar, Button } from "@/components/ui";
import { PartyGame, PhaseTimer } from "@/components/party/PartyGame";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
  gameState: TruthsPlayerView;
  sendAction: (action: GameAction) => void;
  room: Room;
  myId: string;
  onBackToLobby?: () => void;
}

/** Dos verdades y una mentira: escribir las tres frases y adivinar las mentiras de los demás. */
export function TruthsGame(props: Props) {
  const { gameState, sendAction, room, myId } = props;
  return (
    <PartyGame
      {...props}
      renderPhase={(phase) => {
        if (phase === "writing") return <Writing gameState={gameState} sendAction={sendAction} room={room} />;
        return <Presentation gameState={gameState} sendAction={sendAction} room={room} myId={myId} />;
      }}
    />
  );
}

function Writing({ gameState, sendAction, room }: { gameState: TruthsPlayerView; sendAction: (a: GameAction) => void; room: Room }) {
  const { t } = useTranslation();
  const [statements, setStatements] = useState(["", "", ""]);
  const [lieIndex, setLieIndex] = useState<number | null>(null);
  const valid = statements.every((s) => s.trim().length >= 5) && lieIndex !== null;
  const mine = gameState.myStatements;

  if (mine) {
    return (
      <div className="space-y-4 text-center">
        <h2 className="font-display text-xl font-bold">{t("truths.your_statements")}</h2>
        <ol className="space-y-2 text-left">
          {mine.statements.map((s, i) => (
            <li key={i} className={`rounded-xl border px-3 py-2 text-sm ${i === mine.lieIndex ? "border-accent bg-accent/10" : "border-border bg-bg-surface"}`}>
              {s} {i === mine.lieIndex && <span className="text-xs text-accent">({t("truths.lie")})</span>}
            </li>
          ))}
        </ol>
        <p className="text-xs text-text-muted">{t("truths.waiting", { n: gameState.submittedCount, total: room.players.length })}</p>
        <PhaseTimer gameState={gameState} />
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div className="text-center space-y-1">
        <h2 className="font-display text-xl font-bold">{t("truths.write_title")}</h2>
        <p className="text-sm text-text-secondary">{t("truths.write_hint")}</p>
      </div>
      <div className="space-y-3" role="radiogroup" aria-label={t("truths.which_lie")}>
        {statements.map((value, i) => (
          <div key={i} className={`rounded-xl border p-3 space-y-2 ${lieIndex === i ? "border-accent bg-accent/10" : "border-border bg-bg-surface"}`}>
            <label htmlFor={`statement-${i}`} className="text-xs text-text-muted">
              {t("truths.statement_n", { n: i + 1 })}
            </label>
            <input
              id={`statement-${i}`}
              value={value}
              maxLength={120}
              onChange={(e) => setStatements((list) => list.map((s, j) => (j === i ? e.target.value : s)))}
              className="w-full bg-bg-surface-light border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              role="radio"
              aria-checked={lieIndex === i}
              onClick={() => setLieIndex(i)}
              className={`text-xs px-3 py-1 rounded-lg cursor-pointer ${lieIndex === i ? "bg-accent text-white" : "bg-bg-surface-light text-text-secondary"}`}
            >
              {lieIndex === i ? `✓ ${t("truths.is_the_lie")}` : t("truths.mark_lie")}
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-center gap-4">
        <Button
          onClick={() => sendAction({ type: "submit-statements", payload: { statements: statements.map((s) => s.trim()), lieIndex } })}
          disabled={!valid}
        >
          {t("truths.send")}
        </Button>
        <PhaseTimer gameState={gameState} />
      </div>
    </motion.div>
  );
}

function Presentation({
  gameState,
  sendAction,
  room,
  myId,
}: {
  gameState: TruthsPlayerView;
  sendAction: (a: GameAction) => void;
  room: Room;
  myId: string;
}) {
  const { t } = useTranslation();
  const presenter = room.players.find((p) => p.id === gameState.presenterId);
  const isPresenter = gameState.presenterId === myId;
  const { phase, reveal } = gameState;
  const voters = (index: number) =>
    reveal ? Object.entries(reveal.votes).filter(([, v]) => v === index).map(([id]) => room.players.find((p) => p.id === id)) : [];

  return (
    <motion.div key={`${gameState.presenterId}-${phase}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pb-24">
      <div className="text-center space-y-2">
        <p className="text-xs text-text-muted">
          {t("truths.presentation", { n: gameState.presentationNumber, total: gameState.totalPresentations })}
        </p>
        {presenter && (
          <div className="flex items-center justify-center gap-2">
            <Avatar avatarId={presenter.avatarId} size="md" />
            <h2 className="font-display text-xl font-bold">
              {isPresenter ? t("truths.your_turn") : t("truths.statements_of", { name: presenter.nickname })}
            </h2>
          </div>
        )}
        <p className="text-sm text-text-secondary">
          {phase === "questioning" && (isPresenter ? t("truths.defend") : t("truths.ask"))}
          {phase === "voting" && (isPresenter ? t("truths.they_vote") : t("truths.vote_hint"))}
          {phase === "reveal" && t("truths.reveal")}
        </p>
      </div>

      <ol className="space-y-2">
        {gameState.statements.map((statement, i) => {
          const isLie = reveal?.lieIndex === i;
          const votedThis = gameState.myVote === i;
          const canVote = phase === "voting" && !isPresenter && gameState.myVote === null;
          return (
            <li key={i}>
              <button
                type="button"
                disabled={!canVote}
                onClick={() => sendAction({ type: "vote", payload: i })}
                className={`w-full text-left rounded-xl border px-4 py-3 transition-colors ${
                  reveal
                    ? isLie
                      ? "border-accent bg-accent/15"
                      : "border-success/40 bg-success/5"
                    : votedThis
                      ? "border-primary bg-primary/10"
                      : "border-border bg-bg-surface"
                } ${canVote ? "cursor-pointer hover:border-primary" : "cursor-default"}`}
              >
                <span className="font-semibold">{statement}</span>
                {reveal && (
                  <span className={`ml-2 text-xs font-bold ${isLie ? "text-accent" : "text-success"}`}>
                    {isLie ? t("truths.lie_tag") : t("truths.truth_tag")}
                  </span>
                )}
                {reveal && voters(i).length > 0 && (
                  <span className="flex gap-1 mt-2 flex-wrap">
                    {voters(i).map((p) => p && (
                      <span key={p.id} className="flex items-center gap-1 text-xs text-text-muted">
                        <Avatar avatarId={p.avatarId} size="sm" /> {p.nickname}
                      </span>
                    ))}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="flex items-center justify-center gap-4">
        {phase === "questioning" && isPresenter && (
          <Button onClick={() => sendAction({ type: "end-questions" })}>{t("truths.to_vote")}</Button>
        )}
        {phase === "voting" && (
          <span className="text-xs text-text-muted">
            {t("truths.votes", { n: gameState.voteCount, total: Math.max(0, room.players.length - 1) })}
          </span>
        )}
        {reveal && (
          <span className="text-sm">
            {t("truths.points_here", { n: reveal.points[myId] ?? 0 })}
          </span>
        )}
        <PhaseTimer gameState={gameState} />
      </div>
    </motion.div>
  );
}
