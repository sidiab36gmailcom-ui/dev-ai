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
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSend = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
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
        throw new Error(`HTTP ${response.status}`);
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
    } catch {
      setError("تعذر الحصول على رد من الخادم. تحقق من route.ts ومتغيرات البيئة في Render.");
    } finally {
      setIsLoading(false);
    }
  };

  const canSend = (input.trim().length > 0 || attachment !== null) && !isLoading;

  return (
    <div className="flex flex-col h-screen bg-[#0b141a] text-gray-100">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 py-3 bg-[#202c33] border-b border-white/10 shrink-0">
        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-500 via-purple-500 to-cyan-400 flex items-center justify-center text-white font-semibold text-sm">
          AI
        </div>
        <div className="flex flex-col">
          <h1 className="text-base font-medium leading-tight">المساعد الذكي</h1>
          <span className="text-xs text-emerald-400">
            {isLoading ? "يكتب الآن..." : "متصل"}
          </span>
        </div>
      </header>

      {/* Messages */}
      <main className="flex-1 overflow-y-auto px-4 py-6 pb-28 space-y-3">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-gray-400">
            <div className="w-16 h-16 mb-4 rounded-full bg-gradient-to-tr from-blue-500 via-purple-500 to-cyan-400 opacity-90" />
            <p className="text-lg font-medium text-gray-200">ابدأ محادثة جديدة</p>
            <p className="text-sm mt-1">اكتب رسالتك أو أرفق ملفاً من الشريط بالأسفل.</p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2.5 shadow-sm ${
                  msg.role === "user"
                    ? "bg-[#005c4b] text-white rounded-br-sm"
                    : "bg-[#202c33] text-gray-100 rounded-bl-sm"
                }`}
              >
                {msg.attachmentName && (
                  <div className="mb-1.5 flex items-center gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 text-xs text-emerald-200">
                    <span>📎</span>
                    <span className="truncate">{msg.attachmentName}</span>
                  </div>
                )}
                {msg.content && (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {msg.content}
                  </p>
                )}
                <div className="mt-1 text-right text-[10px] text-white/60">
                  {msg.timestamp}
                </div>
              </div>
            </div>
          ))
        )}

        {error && (
          <div className="mx-auto max-w-xl rounded-xl bg-red-950/70 border border-red-500/40 px-4 py-2.5 text-xs text-red-200 text-center">
            {error}
          </div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* Fixed Bottom Pill Bar */}
      <div className="fixed bottom-0 left-0 right-0 px-4 pb-5 pt-2 bg-gradient-to-t from-[#0b141a] via-[#0b141a]/95 to-transparent">
        <div className="mx-auto max-w-3xl">
          {attachment && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#202c33] px-3 py-1.5 text-xs text-gray-200 border border-white/10">
              <span>📎</span>
              <span className="max-w-[220px] truncate">{attachment.name}</span>
              <button
                type="button"
                onClick={clearAttachment}
                aria-label="إزالة المرفق"
                className="ml-1 text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>
          )}

          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 rounded-full bg-[#202c33] px-2 py-2 border border-white/10 shadow-lg"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,.txt,.doc,.docx"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="إرفاق ملف"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-300 hover:bg-white/10 hover:text-white text-2xl leading-none"
            >
              +
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اكتب رسالة..."
              dir="auto"
              className="flex-1 bg-transparent px-2 text-sm text-white placeholder-gray-400 focus:outline-none"
            />

            <button
              type="submit"
              disabled={!canSend}
              aria-label="إرسال"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                canSend
                  ? "bg-[#00a884] text-[#0b141a] hover:bg-[#06cf9c]"
                  : "bg-white/10 text-gray-500 cursor-not-allowed"
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-5 w-5"
              >
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}