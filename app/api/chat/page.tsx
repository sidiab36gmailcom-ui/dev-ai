"use client";

import { useState } from "react";

type Msg = { role: "user" | "assistant"; content: string; meta?: string };

export default function HomePage() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const next: Msg[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل الطلب");

      setMessages([
        ...next,
        {
          role: "assistant",
          content: data.reply || "لا يوجد رد.",
          meta: `النموذج: ${data.model} | بحث: ${data.usedSearch ? "نعم" : "لا"}`,
        },
      ]);
    } catch (err) {
      setMessages([
        ...next,
        { role: "assistant", content: `خطأ: ${(err as Error).message}` },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <div className="flex-1 max-w-3xl w-full mx-auto p-4 space-y-3 overflow-y-auto">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`p-3 rounded-lg whitespace-pre-wrap ${
              m.role === "user" ? "bg-blue-700 self-end" : "bg-slate-900 border border-slate-800"
            }`}
          >
            {m.meta && <div className="text-xs text-slate-400 mb-1">{m.meta}</div>}
            <div>{m.content}</div>
          </div>
        ))}
      </div>

      <form onSubmit={onSubmit} className="border-t border-slate-800 p-3 bg-slate-900">
        <div className="max-w-3xl mx-auto flex gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اكتب سؤالك البرمجي أو البحثي..."
            className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 outline-none"
          />
          <button
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-blue-600 disabled:opacity-50 font-semibold"
          >
            {loading ? "..." : "إرسال"}
          </button>
        </div>
      </form>
    </main>
  );
}