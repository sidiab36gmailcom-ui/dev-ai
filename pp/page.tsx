"use client";

import { useState, type FormEvent } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

export default function Home() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "مرحباً! أنا DEV AI، مساعدك البرمجي الخاص. أخبرني بفكرة مشروعك.",
    },
  ]);

  async function sendMessage(e: FormEvent) {
    e.preventDefault();

    if (!input.trim() || loading) return;

    const userMessage: Message = {
      role: "user",
      content: input.trim(),
    };

    const nextMessages = [...messages, userMessage];

    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: nextMessages,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "حدث خطأ");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply,
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            error instanceof Error
              ? error.message
              : "تعذر الاتصال بالمساعد.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      style={{
        maxWidth: 900,
        margin: "auto",
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        padding: 20,
        boxSizing: "border-box",
      }}
    >
      <header
        style={{
          padding: "20px 0",
          borderBottom: "1px solid #263244",
        }}
      >
        <h1 style={{ margin: 0, color: "#38bdf8" }}>
          DEV AI
        </h1>

        <p style={{ color: "#94a3b8" }}>
          مساعدك الذكي لهندسة البرمجيات
        </p>
      </header>

      <section
        style={{
          flex: 1,
          padding: "24px 0",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        {messages.map((message, index) => (
          <div
            key={index}
            style={{
              alignSelf:
                message.role === "user"
                  ? "flex-start"
                  : "flex-end",
              background:
                message.role === "user"
                  ? "#1d4ed8"
                  : "#172033",
              padding: 16,
              borderRadius: 16,
              maxWidth: "85%",
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
              lineHeight: 1.8,
            }}
          >
            {message.content}
          </div>
        ))}

        {loading && (
          <div style={{ color: "#38bdf8" }}>
            DEV AI يفكر...
          </div>
        )}
      </section>

      <form
        onSubmit={sendMessage}
        style={{
          display: "flex",
          gap: 10,
          padding: "16px 0",
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="اكتب فكرة مشروعك هنا..."
          rows={2}
          style={{
            flex: 1,
            minWidth: 0,
            resize: "vertical",
            padding: 14,
            borderRadius: 12,
            border: "1px solid #334155",
            background: "#111827",
            color: "#ffffff",
            fontSize: 16,
          }}
        />

        <button
          type="submit"
          disabled={loading}
          style={{
            background: "#0284c7",
            color: "#ffffff",
            border: "none",
            borderRadius: 12,
            padding: "0 22px",
            cursor: "pointer",
            fontWeight: "bold",
          }}
        >
          إرسال
        </button>
      </form>
    </main>
  );
}