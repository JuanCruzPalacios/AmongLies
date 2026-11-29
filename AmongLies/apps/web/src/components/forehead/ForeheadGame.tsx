"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { ForeheadAnswer, ForeheadPlayerView, GameAction, Room } from "@amonglies/shared";
import { Avatar, Button } from "@/components/ui";
import { PartyGame, PhaseTimer } from "@/components/party/PartyGame";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
  gameState: ForeheadPlayerView;
  sendAction: (action: GameAction) => void;
  room: Room;
  myId: string;
  onBackToLobby?: () => void;
}

/** En la frente: todos ven tu carta menos vos; preguntás por sí o no y arriesgás. */
export function ForeheadGame(props: Props) {
  const { gameState, sendAction, room, myId } = props;
  return (
    <PartyGame
      {...props}
      renderPhase={() => <Turn gameState={gameState} sendAction={sendAction} room={room} myId={myId} />}
    />
  );
}

const ANSWER_STYLE: Record<ForeheadAnswer, string> = {
  yes: "bg-success/15 text-success border-success/40",
  no: "bg-accent/15 text-accent border-accent/40",
  unknown: "bg-bg-surface-light text-text-secondary border-border",
};

function Turn({
  gameState,
  sendAction,
  room,
  myId,
}: {
  gameState: ForeheadPlayerView;
  sendAction: (a: GameAction) => void;
  room: Room;
  myId: string;
}) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState("");
  const [guess, setGuess] = useState("");
  const { phase, reveal, history } = gameState;
  const age = gameState.settings.mode === "age";
  const guesser = room.players.find((p) => p.id === gameState.guesserId);
  const isGuesser = gameState.guesserId === myId;
  const answerLabel = (a: ForeheadAnswer) => t(`forehead.answer.${a}`);

  // Al cambiar de turno se limpian los campos.
  const turnKey = `${gameState.round}-${gameState.turnNumber}`;
  const [lastTurn, setLastTurn] = useState(turnKey);
  if (lastTurn !== turnKey) {
    setLastTurn(turnKey);
    setQuestion("");
    setGuess("");
  }

  const cardText = (text: string) => (age ? t("forehead.age_card", { n: text }) : text);
  const shownCard = reveal?.card ?? gameState.card;

  return (
    <motion.div key={turnKey} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 pb-24">
      <div className="text-center space-y-2">
        <p className="text-xs text-text-muted">{t("forehead.turn", { n: gameState.turnNumber, total: gameState.totalTurns })}</p>
        {guesser && (
          <div className="flex items-center justify-center gap-2">
            <Avatar avatarId={guesser.avatarId} size="md" />
            <h2 className="font-display text-xl font-bold">
              {isGuesser ? t("forehead.your_card") : t("forehead.card_of", { name: guesser.nickname })}
            </h2>
          </div>
        )}
      </div>

      <div className="flex justify-center">
        <motion.div
          key={`${turnKey}-${phase === "reveal"}`}
          initial={{ rotateY: 90 }}
          animate={{ rotateY: 0 }}
          className={`min-w-48 rounded-2xl border-2 px-8 py-6 text-center shadow-lg ${
            reveal ? (reveal.correct ? "border-success bg-success/10" : "border-accent bg-accent/10") : "border-primary bg-primary/10"
          }`}
          data-testid="forehead-card"
        >
          <span className="font-display text-3xl font-bold">{shownCard ? cardText(shownCard) : "❓"}</span>
          {!shownCard && <p className="text-xs text-text-muted mt-2">{t("forehead.hidden")}</p>}
        </motion.div>
      </div>

      {reveal && (
        <div className="text-center space-y-1">
          <p className={`font-bold ${reveal.correct ? "text-success" : "text-accent"}`}>
            {reveal.correct ? t("forehead.correct") : t("forehead.wrong")}
          </p>
          {reveal.guess && <p className="text-sm text-text-secondary">{t("forehead.said", { guess: age ? cardText(reveal.guess) : reveal.guess })}</p>}
          <p className="text-sm">{t("forehead.points_here", { n: reveal.points[myId] ?? 0 })}</p>
        </div>
      )}

      {phase === "answering" && gameState.currentQuestion && (
        <div className="text-center space-y-3">
          <p className="font-display text-xl font-bold" data-testid="forehead-question">
            “{gameState.currentQuestion}”
          </p>
          {isGuesser ? (
            <p className="text-sm text-text-secondary">{t("forehead.they_answer")}</p>
          ) : (
            <div className="flex justify-center gap-2" role="group" aria-label={t("forehead.answer_label")}>
              {(["yes", "no", "unknown"] as ForeheadAnswer[]).map((a) => (
                <Button
                  key={a}
                  variant={gameState.myAnswer === a ? "primary" : "secondary"}
                  disabled={gameState.myAnswer !== null}
                  onClick={() => sendAction({ type: "answer", payload: a })}
                >
                  {answerLabel(a)}
                </Button>
              ))}
            </div>
          )}
          <p className="text-xs text-text-muted">
            {t("forehead.answers", { n: gameState.answerCount, total: Math.max(0, room.players.length - 1) })}
          </p>
        </div>
      )}

      {phase === "asking" && !isGuesser && guesser && (
        <p className="text-center text-sm text-text-secondary">{t("forehead.thinking", { name: guesser.nickname })}</p>
      )}

      {phase === "asking" && isGuesser && (
        <div className="space-y-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim()) {
                sendAction({ type: "ask", payload: question.trim() });
                setQuestion("");
              }
            }}
          >
            <input
              value={question}
              maxLength={120}
              disabled={gameState.questionsLeft <= 0}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={age ? t("forehead.question_placeholder_age") : t("forehead.question_placeholder")}
              aria-label={t("forehead.question")}
              className="flex-1 bg-bg-surface-light border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary disabled:opacity-50"
            />
            <Button type="submit" disabled={!question.trim() || gameState.questionsLeft <= 0}>
              {t("forehead.ask")}
            </Button>
          </form>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!guess.trim()) return;
              sendAction({ type: "guess", payload: age ? Number(guess) : guess.trim() });
              setGuess("");
            }}
          >
            <input
              value={guess}
              type={age ? "number" : "text"}
              min={age ? 0 : undefined}
              max={age ? 120 : undefined}
              maxLength={40}
              onChange={(e) => setGuess(e.target.value)}
              placeholder={age ? t("forehead.guess_placeholder_age") : t("forehead.guess_placeholder")}
              aria-label={t("forehead.guess")}
              className="flex-1 bg-bg-surface-light border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
            <Button type="submit" variant="secondary" disabled={!guess.trim()}>
              {t("forehead.try")}
            </Button>
          </form>
          <p className="text-center text-xs text-text-muted">
            {t("forehead.left", { q: gameState.questionsLeft, g: gameState.guessesLeft })}
          </p>
        </div>
      )}

      {gameState.wrongGuesses.length > 0 && (
        <p className="text-center text-xs text-text-muted">
          {t("forehead.wrong_guesses")}{" "}
          {gameState.wrongGuesses.map((g, i) => (
            <span key={i} className="line-through mr-2">
              {g}
            </span>
          ))}
        </p>
      )}

      {history.length > 0 && (
        <ol className="space-y-1.5" aria-label={t("forehead.history")}>
          {history.map((q, i) => (
            <li key={i} className="flex items-center gap-2 rounded-xl border border-border bg-bg-surface px-3 py-2 text-sm">
              <span className="flex-1">{q.text}</span>
              <span className={`rounded-lg border px-2 py-0.5 text-xs font-bold ${ANSWER_STYLE[q.answer]}`}>
                {answerLabel(q.answer)}
              </span>
              <span className="text-xs text-text-muted w-12 text-right">
                {q.yes}✓ {q.no}✗
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="flex justify-center">
        <PhaseTimer gameState={gameState} />
      </div>
    </motion.div>
  );
}
