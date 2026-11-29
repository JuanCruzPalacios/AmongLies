"use client";

import { useState } from "react";
import { motion, Reorder } from "framer-motion";
import type { GameAction, RankingCard, RankingPlayerView, Room } from "@amonglies/shared";
import { Avatar, Button } from "@/components/ui";
import { PartyGame, PhaseTimer } from "@/components/party/PartyGame";
import { useTranslation } from "@/hooks/useTranslation";

interface Props {
  gameState: RankingPlayerView;
  sendAction: (action: GameAction) => void;
  room: Room;
  myId: string;
  /** Sin esto no se muestra "Volver al lobby" (p. ej. dentro del modo aleatorio). */
  onBackToLobby?: () => void;
}

/** Ranking secreto: escribir una palabra para tu número y ordenar las de todos. */
export function RankingGame(props: Props) {
  const { gameState, sendAction, room, myId } = props;
  return (
    <PartyGame
      {...props}
      renderPhase={(phase) => {
        if (phase === "writing") return <Writing gameState={gameState} sendAction={sendAction} room={room} />;
        if (phase === "ordering") return <Ordering gameState={gameState} sendAction={sendAction} room={room} />;
        return null;
      }}
      roundResult={<Reveal gameState={gameState} room={room} myId={myId} />}
    />
  );
}

function ThemeBanner({ gameState }: { gameState: RankingPlayerView }) {
  const { t } = useTranslation();
  return (
    <div className="bg-bg-surface border border-border rounded-2xl p-4 text-center space-y-2">
      <p className="text-xs text-text-muted uppercase tracking-widest">{t("ranking.theme")}</p>
      <h2 className="font-display text-2xl font-bold">{gameState.theme.title}</h2>
      <div className="flex justify-between text-xs text-text-secondary gap-4">
        <span>
          <b className="font-mono text-primary">1</b> = {gameState.theme.low}
        </span>
        <span>
          <b className="font-mono text-primary">100</b> = {gameState.theme.high}
        </span>
      </div>
    </div>
  );
}

function Writing({ gameState, sendAction, room }: { gameState: RankingPlayerView; sendAction: (a: GameAction) => void; room: Room }) {
  const { t } = useTranslation();
  const [word, setWord] = useState("");
  const number = gameState.myNumber;

  function submit() {
    const value = word.trim();
    if (value) sendAction({ type: "submit-word", payload: value });
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <ThemeBanner gameState={gameState} />
      <div className="bg-bg-surface border border-primary/40 rounded-2xl p-5 text-center space-y-3">
        <p className="text-sm text-text-secondary">{t("ranking.your_number")}</p>
        <p className="font-display text-6xl font-black text-primary" aria-label={t("ranking.your_number")}>
          {number ?? "?"}
        </p>
        {number !== null && (
          <div className="relative h-2 rounded-full bg-bg-surface-light" aria-hidden>
            <div className="absolute -top-1 w-4 h-4 rounded-full bg-primary -translate-x-1/2" style={{ left: `${number}%` }} />
          </div>
        )}
      </div>

      {gameState.myWord ? (
        <div className="text-center space-y-1">
          <p className="text-sm">
            {t("ranking.your_word")} <b>“{gameState.myWord}”</b>
          </p>
          <p className="text-xs text-text-muted">
            {t("ranking.waiting", { n: gameState.doneCount, total: room.players.length })}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor="ranking-word" className="text-sm text-text-secondary block">
            {t("ranking.write_hint")}
          </label>
          <div className="flex gap-2">
            <input
              id="ranking-word"
              value={word}
              onChange={(e) => setWord(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              maxLength={40}
              placeholder={t("ranking.word_placeholder")}
              className="flex-1 min-w-0 bg-bg-surface-light border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-primary"
            />
            <Button onClick={submit} disabled={!word.trim()}>
              {t("ranking.send")}
            </Button>
          </div>
          <p className="text-xs text-text-muted">{t("ranking.no_numbers")}</p>
        </div>
      )}
      <div className="text-center">
        <PhaseTimer gameState={gameState} />
      </div>
    </motion.div>
  );
}

function Ordering({ gameState, sendAction, room }: { gameState: RankingPlayerView; sendAction: (a: GameAction) => void; room: Room }) {
  const { t } = useTranslation();
  const [items, setItems] = useState<RankingCard[]>(gameState.cards);
  const [cardKey, setCardKey] = useState(() => gameState.cards.map((c) => c.id).join(","));
  // Si cambian las cartas (alguien se fue), se sacan las que ya no están y se suman las nuevas.
  const currentKey = gameState.cards.map((c) => c.id).join(",");
  if (currentKey !== cardKey) {
    setCardKey(currentKey);
    const ids = new Set(gameState.cards.map((c) => c.id));
    const kept = items.filter((c) => ids.has(c.id));
    setItems([...kept, ...gameState.cards.filter((c) => !kept.some((k) => k.id === c.id))]);
  }
  const sent = gameState.myOrder !== null;

  const shown = sent
    ? gameState.myOrder!.map((id) => gameState.cards.find((c) => c.id === id)).filter((c): c is RankingCard => !!c)
    : items;

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    setItems(next);
  }

  const author = (id: string | null) => (id ? room.players.find((p) => p.id === id) : undefined);

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 pb-24">
      <ThemeBanner gameState={gameState} />
      <p className="text-sm text-text-secondary text-center">
        {sent ? t("ranking.order_sent", { n: gameState.doneCount, total: room.players.length }) : t("ranking.order_hint")}
      </p>
      <div className="flex items-center justify-between text-xs text-text-muted px-1">
        <span>▲ 1 · {gameState.theme.low}</span>
      </div>
      <Reorder.Group axis="y" values={shown} onReorder={sent ? () => {} : setItems} className="space-y-2" aria-label={t("ranking.order_hint")}>
        {shown.map((card, index) => {
          const mine = card.text === gameState.myWord;
          const by = author(card.authorId);
          return (
            <Reorder.Item
              key={card.id}
              value={card}
              dragListener={!sent}
              className={`flex items-center gap-3 rounded-xl border px-3 py-3 bg-bg-surface select-none ${
                sent ? "cursor-default" : "cursor-grab active:cursor-grabbing"
              } ${mine ? "border-primary" : "border-border"}`}
            >
              <span className="w-6 text-center font-mono text-xs text-text-muted">{index + 1}</span>
              {by && <Avatar avatarId={by.avatarId} size="sm" />}
              <span className="flex-1 font-semibold">
                {card.text}
                {mine && <span className="ml-2 text-xs text-primary font-normal">({t("ranking.yours")})</span>}
              </span>
              {!sent && (
                <span className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={t("ranking.move_up", { word: card.text })}
                    className="w-8 h-8 rounded-lg bg-bg-surface-light text-text-secondary disabled:opacity-30 cursor-pointer"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === items.length - 1}
                    aria-label={t("ranking.move_down", { word: card.text })}
                    className="w-8 h-8 rounded-lg bg-bg-surface-light text-text-secondary disabled:opacity-30 cursor-pointer"
                  >
                    ↓
                  </button>
                </span>
              )}
            </Reorder.Item>
          );
        })}
      </Reorder.Group>
      <div className="flex items-center justify-between text-xs text-text-muted px-1">
        <span>▼ 100 · {gameState.theme.high}</span>
      </div>
      <div className="flex items-center justify-center gap-4">
        {!sent && (
          <Button onClick={() => sendAction({ type: "submit-order", payload: items.map((c) => c.id) })}>
            {t("ranking.confirm_order")}
          </Button>
        )}
        <PhaseTimer gameState={gameState} />
      </div>
    </motion.div>
  );
}

function Reveal({ gameState, room, myId }: { gameState: RankingPlayerView; room: Room; myId: string }) {
  const { t } = useTranslation();
  const result = gameState.lastResult;
  if (!result) return null;
  const myOrder = result.players[myId]?.order ?? null;
  const mine = result.players[myId];
  const player = (id: string) => room.players.find((p) => p.id === id);

  return (
    <div className="space-y-3">
      <div className="bg-bg-surface border border-border rounded-2xl p-4 space-y-3">
        <h3 className="font-display font-bold text-center">{result.theme.title}</h3>
        <p className="text-xs text-text-muted text-center">{t("ranking.real_order")}</p>
        <ol className="space-y-1.5">
          {result.cards.map((card, index) => {
            const by = player(card.authorId);
            const placedRight = myOrder ? myOrder[index] === card.id : null;
            return (
              <li key={card.id} className="flex items-center gap-3 px-2 py-1.5 rounded-xl bg-bg-surface-light">
                <span className="w-10 text-center font-mono font-bold text-primary">{card.number}</span>
                <span className="flex-1 text-sm font-semibold">{card.text}</span>
                {by && (
                  <span className="flex items-center gap-1 text-xs text-text-muted">
                    <Avatar avatarId={by.avatarId} size="sm" /> {by.nickname}
                  </span>
                )}
                {placedRight !== null && (
                  <span className={placedRight ? "text-success" : "text-danger"} aria-label={placedRight ? t("ranking.right") : t("ranking.wrong")}>
                    {placedRight ? "✓" : "✗"}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        {mine && (
          <p className="text-sm text-center">
            {mine.order === null
              ? t("ranking.no_order")
              : t("ranking.my_points", { order: mine.orderPoints, communicate: mine.communicatePoints })}
          </p>
        )}
      </div>
    </div>
  );
}
