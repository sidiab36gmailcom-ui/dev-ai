"use client";

import React, { useState, useRef, useEffect } from "react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const nowTime = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isLoading) return;

    setError(null);
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      content: text,
      timestamp: nowTime(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || `HTTP ${res.status}`);
      }

      const data = await res.json();
      const reply = data.reply ?? data.message ?? data.content ?? "تم الاستلام.";

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-a`,
          role: "assistant",
          content: String(reply),
          timestamp: nowTime(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر الحصول على رد من الخادم.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100dvh",
        width: "100%",
        backgroundColor: "#0b141a",
        color: "#e9edef",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "16px 12px",
          display: "flex",
          flexDirection: "column",
          gap: "10px",
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              display: "flex",
              justifyContent: msg.role === "user" ? "flex-end" : "flex-start",
            }}
          >
            <div
              style={{
                maxWidth: "82%",
                padding: "10px 14px",
                borderRadius: "18px",
                backgroundColor: msg.role === "user" ? "#005c4b" : "#202c33",
                color: "#ffffff",
                fontSize: "15px",
                lineHeight: 1.5,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              <div dir="auto">{msg.content}</div>
              <div style={{ fontSize: "10px", opacity: 0.65, textAlign: "right", marginTop: "4px" }}>
                {msg.timestamp}
              </div>
            </div>
          </div>
        ))}

        {isLoading && (
          <div style={{ fontSize: "13px", color: "#8696a0", paddingInline: "6px" }}>
            ...
          </div>
        )}

        {error && (
          <div
            style={{
              backgroundColor: "#451a1a",
              color: "#fecaca",
              padding: "10px 12px",
              borderRadius: "12px",
              fontSize: "13px",
              textAlign: "center",
            }}
          >
            {error}
          </div>
        )}

        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSend}
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "10px 12px calc(12px + env(safe-area-inset-bottom))",
          backgroundColor: "#111b21",
          borderTop: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="اكتب رسالة..."
          dir="auto"
          style={{
            flex: 1,
            height: "52px",
            borderRadius: "9999px",
            backgroundColor: "#202c33",
            color: "#ffffff",
            border: "1px solid rgba(255,255,255,0.12)",
            padding: "0 18px",
            fontSize: "16px",
            outline: "none",
            minWidth: 0,
          }}
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          style={{
            height: "52px",
            padding: "0 20px",
            borderRadius: "9999px",
            backgroundColor: "#00a884",
            color: "#0b141a",
            fontWeight: 700,
            fontSize: "15px",
            border: "none",
            cursor: "pointer",
            flexShrink: 0,
            opacity: isLoading || !input.trim() ? 0.55 : 1,
          }}
        >
          إرسال
        </button>
      </form>
    </div>
  );
}