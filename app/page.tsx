"use client";

import React, { useState, useRef, useEffect } from "react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachmentName?: string | null;
  timestamp: string;
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const formatTime = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setAttachment(file);
  };

  const clearAttachment = () => {
    setAttachment(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && !attachment) || isLoading) return;

    setError(null);

    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      content: trimmed,
      attachmentName: attachment?.name ?? null,
      timestamp: formatTime(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    const fileToSend = attachment;
    clearAttachment();
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed || `مرفق: ${fileToSend?.name ?? ""}`,
          attachmentName: fileToSend?.name ?? null,
          history: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        throw new Error(errData?.error || `HTTP ${response.status}`);
      }

      const data = await response.json();
      const replyText =
        data.reply ?? data.message ?? data.content ?? "تم استلام رسالتك.";

      const assistantMsg: ChatMessage = {
        id: `${Date.now()}-a`,
        role: "assistant",
        content: String(replyText),
        timestamp: formatTime(),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "تعذر الحصول على رد من الخادم."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const hasContent = input.trim().length > 0 || attachment !== null;

  return (
    <div
      dir="ltr"
      className="chat-wallpaper flex flex-col h-[100dvh] w-full overflow-hidden text-[#e9edef]"
    >
      {/* Header */}
      <header className="flex items-center gap-3 px-3 py-2.5 bg-[#111b21]/95 backdrop-blur border-b border-white/10 shrink-0">
        <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#00a884] via-sky-500 to-indigo-500 flex items-center justify-center text-white font-semibold text-xs">
          AI
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-[15px] font-medium text-white truncate">
            Meta AI
          </span>
          <span className="text-[11px] text-[#00a884]">
            {isLoading ? "typing..." : "online"}
          </span>
        </div>
      </header>

      {/* Messages area */}
      <main className="flex-1 overflow-y-auto px-3 py-4 space-y-2.5">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm shadow ${
                msg.role === "user"
                  ? "bg-[#005c4b] text-white rounded-br-sm"
                  : "bg-[#202c33] text-[#e9edef] rounded-bl-sm"
              }`}
            >
              {msg.attachmentName && (
                <div className="mb-1 text-xs text-emerald-200 truncate">
                  📎 {msg.attachmentName}
                </div>
              )}
              {msg.content && (
                <p
                  dir="auto"
                  className="whitespace-pre-wrap break-words leading-relaxed"
                >
                  {msg.content}
                </p>
              )}
              <div className="mt-1 text-right text-[10px] text-white/60">
                {msg.timestamp}
              </div>
            </div>
          </div>
        ))}

        {error && (
          <div className="mx-auto max-w-md rounded-xl bg-red-950/80 border border-red-500/40 px-3 py-2 text-xs text-red-200 text-center">
            {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* Bottom Composer Bar */}
      <div
        className="shrink-0 w-full bg-[#0b141a]/95 px-2 pt-1.5 border-t border-white/5"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        {attachment && (
          <div className="mb-1.5 mx-1 inline-flex items-center gap-2 rounded-full bg-[#202c33] px-3 py-1 text-xs text-gray-200 border border-white/10">
            <span className="max-w-[220px] truncate">{attachment.name}</span>
            <button
              type="button"
              onClick={clearAttachment}
              aria-label="Remove attachment"
              className="text-gray-400 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}

        <form onSubmit={handleSend} className="flex items-center gap-2 w-full">
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileChange}
            style={{ display: "none" }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            style={{ display: "none" }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#aebac1] hover:bg-white/10 active:scale-95 transition"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
            >
              <path strokeLinecap="round" d="M12 5v14M5 12h14" />
            </svg>
          </button>

          <div className="flex flex-1 items-center rounded-full bg-[#202c33] px-3.5 h-11 border border-white/5 min-w-0">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              dir="auto"
              aria-label="Message"
              className="flex-1 min-w-0 bg-transparent text-[15px] text-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              aria-label="Camera"
              className="ml-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#aebac1] hover:text-white transition"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 8h2.5l1.5-2h8l1.5 2H20a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2v-8a2 2 0 012-2z"
                />
                <circle cx="12" cy="14" r="3.2" />
              </svg>
            </button>
          </div>

          <button
            type={hasContent ? "submit" : "button"}
            disabled={isLoading}
            onClick={!hasContent ? () => fileInputRef.current?.click() : undefined}
            aria-label={hasContent ? "Send" : "Voice"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-[#0b141a] hover:bg-[#06cf9c] active:scale-95 transition disabled:opacity-50"
          >
            {hasContent ? (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                <path d="M12 14a3 3 0 003-3V6a3 3 0 00-6 0v5a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V21h2v-3.08A7 7 0 0019 11h-2z" />
              </svg>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}