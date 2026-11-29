"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Avatar } from "@/components/ui";
import { useTranslation } from "@/hooks/useTranslation";
import { useRoomStore } from "@/stores/roomStore";
import { getSocket } from "@/lib/socket";

interface Props {
  myId: string;
  /** false = sólo lectura (p. ej. un eliminado en la familia Impostor). */
  canChat?: boolean;
  /** Algo a mostrar arriba de los mensajes en el panel de escritorio. */
  desktopTop?: ReactNode;
}

/** Chat de la partida: panel lateral en escritorio y cajón con botón flotante en el celular. */
export function GameChat({ myId, canChat = true, desktopTop }: Props) {
  const { t } = useTranslation();
  const chatMessages = useRoomStore((s) => s.room?.chat ?? []);
  const listRef = useRef<HTMLDivElement>(null);
  const mobileListRef = useRef<HTMLDivElement>(null);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  // Mensajes de jugadores ya vistos en el drawer mobile (para el contador de no leídos)
  const playerMessageCount = chatMessages.filter((m) => m.type === "player").length;
  const [seenCount, setSeenCount] = useState(playerMessageCount);
  const unreadCount = mobileChatOpen ? 0 : Math.max(0, playerMessageCount - seenCount);

  function closeMobileChat() {
    setMobileChatOpen(false);
    setSeenCount(playerMessageCount);
  }

  // Desktop scroll
  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [chatMessages.length]);

  // Mobile scroll when drawer is open
  useEffect(() => {
    if (mobileChatOpen && mobileListRef.current) {
      mobileListRef.current.scrollTop = mobileListRef.current.scrollHeight;
    }
  }, [chatMessages.length, mobileChatOpen]);

  return (
    <>
      {/* ── Desktop side panel ─────────────────────────────────────────── */}
        <div className="hidden lg:flex w-68 xl:w-72 flex-col border-l border-border shrink-0" style={{ background: "var(--color-bg-surface)" }}>
          <div className="px-4 py-3 border-b border-border shrink-0">
            <h3 className="font-display font-bold text-xs text-text-secondary uppercase tracking-widest">{t("lobby.chat")}</h3>
          </div>

          {!canChat && (
            <div className="mx-3 mt-3 mb-1 bg-danger/10 border border-danger/30 rounded-xl px-3 py-2 flex items-center gap-2 shrink-0">
              <span className="text-lg">👻</span>
              <p className="text-danger text-xs font-semibold leading-tight">
                {t("game.chat.eliminated")}<br />
                <span className="font-normal text-text-muted">{t("game.chat.cant_chat_sentence")}</span>
              </p>
            </div>
          )}

          {desktopTop}

          <ChatMessages messages={chatMessages as ChatMsg[]} myId={myId} listRef={listRef} />

          {!canChat ? (
            <div className="p-3 border-t border-border shrink-0">
              <div className="w-full py-2.5 px-3 rounded-xl bg-bg-surface-light text-text-muted text-xs text-center border border-border">
                {t("game.chat.cant_chat")}
              </div>
            </div>
          ) : (
            <SideChatInput onSend={(msg) => getSocket().emit("chat:send", { message: msg })} t={t} />
          )}
        </div>

      {/* ── Mobile chat drawer ─────────────────────────────────────────── */}
      <>
          {/* Floating button */}
          <button
            onClick={() => setMobileChatOpen(true)}
            className="lg:hidden fixed bottom-5 right-5 z-40 w-14 h-14 bg-primary rounded-full shadow-lg flex items-center justify-center text-white text-2xl active:scale-95 transition-transform"
            aria-label={t("game.chat.open")}
          >
            💬
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-danger text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {/* Drawer */}
          <AnimatePresence>
            {mobileChatOpen && (
              <>
                {/* Backdrop */}
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={closeMobileChat}
                  className="lg:hidden fixed inset-0 bg-black/50 z-40"
                />

                {/* Sheet */}
                <motion.div
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", damping: 30, stiffness: 300 }}
                  className="lg:hidden fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-3xl overflow-hidden"
                  style={{ height: "75dvh", background: "var(--color-bg-surface)" }}
                >
                  {/* Handle + header */}
                  <div className="shrink-0 px-4 pt-3 pb-2 border-b border-border flex items-center justify-between">
                    <div className="w-10 h-1 bg-border rounded-full mx-auto absolute left-1/2 -translate-x-1/2 top-2" />
                    <h3 className="font-display font-bold text-sm text-text-secondary uppercase tracking-widest">{t("lobby.chat")}</h3>
                    <button
                      onClick={closeMobileChat}
                      className="text-text-muted text-xl leading-none p-1"
                      aria-label={t("social.toast.close")}
                    >
                      ×
                    </button>
                  </div>

                  {!canChat && (
                    <div className="mx-3 mt-2 bg-danger/10 border border-danger/30 rounded-xl px-3 py-2 flex items-center gap-2 shrink-0">
                      <span>👻</span>
                      <p className="text-danger text-xs font-semibold">
                        {t("game.chat.eliminated_read_only")}
                      </p>
                    </div>
                  )}

                  <ChatMessages messages={chatMessages as ChatMsg[]} myId={myId} listRef={mobileListRef} />

                  {!canChat ? (
                    <div className="p-3 border-t border-border shrink-0">
                      <div className="w-full py-2.5 px-3 rounded-xl bg-bg-surface-light text-text-muted text-xs text-center border border-border">
                        {t("game.chat.cant_chat")}
                      </div>
                    </div>
                  ) : (
                    <SideChatInput onSend={(msg) => getSocket().emit("chat:send", { message: msg })} t={t} />
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </>
    </>
  );
}

// ── Shared chat messages list ───────────────────────────────────────────────

type ChatMsg = { id: string; type: string; message: string; playerId: string; playerNickname: string; playerAvatarId: string };

function ChatMessages({
  messages,
  myId,
  listRef,
}: {
  messages: ChatMsg[];
  myId: string;
  listRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { t } = useTranslation();
  const chatMessages = messages;

  return (
    <div ref={listRef} className="flex-1 overflow-y-auto overflow-x-hidden min-h-0 py-3 px-3 space-y-1">
      {chatMessages.length === 0 && (
        <p className="text-text-muted text-xs text-center py-10 opacity-60">{t("chat.empty")}</p>
      )}
      {chatMessages.map((msg, idx) => {
        const isMe = msg.playerId === myId;
        const prevMsg = chatMessages[idx - 1];
        const isSameAuthor = prevMsg?.type === "player" && prevMsg.playerId === msg.playerId;

        if (msg.type === "system") {
          return (
            <div key={msg.id} className="flex items-center gap-2 py-2">
              <div className="flex-1 h-px bg-border opacity-50" />
              <span className="text-text-muted text-xs font-mono opacity-70 min-w-0 text-center whitespace-pre-wrap [overflow-wrap:anywhere]">{msg.message}</span>
              <div className="flex-1 h-px bg-border opacity-50" />
            </div>
          );
        }

        return (
          <div key={msg.id} className={`flex gap-2 items-end ${isMe ? "flex-row-reverse" : ""} ${isSameAuthor ? "mt-0.5" : "mt-2"}`}>
            <div className="shrink-0 w-7 self-end">
              {!isSameAuthor && !isMe && (
                <Avatar avatarId={msg.playerAvatarId} size="sm" />
              )}
            </div>
            <div className={`flex flex-col min-w-0 max-w-[78%] ${isMe ? "items-end" : "items-start"}`}>
              {!isSameAuthor && (
                <span className={`text-xs font-semibold mb-0.5 px-1 max-w-full truncate ${isMe ? "text-primary" : "text-text-secondary"}`}>
                  {isMe ? t("chat.you") : msg.playerNickname}
                </span>
              )}
              <div className={`px-3 py-1.5 rounded-2xl text-sm leading-snug break-words whitespace-pre-wrap [overflow-wrap:anywhere] max-w-full ${
                isMe
                  ? "bg-primary/20 text-text-primary rounded-br-sm"
                  : "bg-bg-surface-light text-text-primary rounded-bl-sm"
              }`}>
                {msg.message}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Side chat input ─────────────────────────────────────────────────────────

function SideChatInput({ onSend, t }: { onSend: (msg: string) => void; t: (k: string) => string }) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleSend() {
    const v = inputRef.current?.value.trim();
    if (!v) return;
    onSend(v);
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="p-3 border-t border-border shrink-0 flex items-center gap-2">
      <input
        ref={inputRef}
        type="text"
        onKeyDown={handleKeyDown}
        placeholder={t("chat.placeholder")}
        maxLength={200}
        className="flex-1 min-w-0 bg-bg-surface-light border border-border rounded-xl px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-primary transition-colors"
      />
      <button
        onClick={handleSend}
        className="shrink-0 bg-primary hover:bg-primary-light text-white w-9 h-9 rounded-xl text-base font-bold cursor-pointer transition-colors flex items-center justify-center"
        aria-label={t("chat.send")}
      >
        ↑
      </button>
    </div>
  );
}
