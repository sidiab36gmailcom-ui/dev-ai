"use client";

import { useEffect, useRef, useState } from "react";

type Role = "user" | "assistant";

interface Message {
  id: string;
  role: Role;
  text: string;
  time: string;
}

interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: number;
}

interface Attachment {
  name: string;
  mimeType: string;
  data: string; // base64
}

const STORAGE_KEY = "dev_ai_conversations_v1";

function nowTime() {
  return new Date().toLocaleTimeString("ar-EG", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export default function HomePage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: Conversation[] = JSON.parse(saved);
        if (parsed.length > 0) {
          setConversations(parsed);
          setActiveId(parsed[0].id);
          return;
        }
      }
    } catch {}

    const fresh: Conversation = {
      id: crypto.randomUUID(),
      title: "محادثة جديدة",
      messages: [],
      updatedAt: Date.now(),
    };
    setConversations([fresh]);
    setActiveId(fresh.id);
  }, []);

  useEffect(() => {
    if (conversations.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
    }
  }, [conversations]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversations, activeId, loading]);

  const activeConv = conversations.find((c) => c.id === activeId);

  function startNewChat() {
    const fresh: Conversation = {
      id: crypto.randomUUID(),
      title: "محادثة جديدة",
      messages: [],
      updatedAt: Date.now(),
    };
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setDrawerOpen(false);
  }

  function deleteChat(id: string) {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length === 0) {
        const fresh: Conversation = {
          id: crypto.randomUUID(),
          title: "محادثة جديدة",
          messages: [],
          updatedAt: Date.now(),
        };
        setActiveId(fresh.id);
        return [fresh];
      }
      if (id === activeId) setActiveId(next[0].id);
      return next;
    });
  }

  function handleFiles(files: FileList | null) {
    if (!files) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(",")[1] ?? "";
        setAttachments((prev) => [
          ...prev,
          { name: file.name, mimeType: file.type || "application/octet-stream", data: base64 },
        ]);
      };
      reader.readAsDataURL(file);
    });
  }

  async function sendMessage(e?: React.FormEvent) {
    e?.preventDefault();
    if ((!input.trim() && attachments.length === 0) || loading || !activeConv) return;

    const userText = input.trim();
    const currentAttachments = attachments;
    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      text: userText || currentAttachments.map((a) => "📎 " + a.name).join(" • "),
      time: nowTime(),
    };

    const historyPayload = activeConv.messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConv.id
          ? {
              ...c,
              title: c.messages.length === 0 && userText ? userText.slice(0, 32) : c.title,
              messages: [...c.messages, userMsg],
              updatedAt: Date.now(),
            }
          : c
      )
    );

    setInput("");
    setAttachments([]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          history: historyPayload,
          attachments: currentAttachments.map(({ mimeType, data }) => ({ mimeType, data })),
        }),
      });

      const data = await res.json();
      const replyText = res.ok ? data.reply || "لم يصل رد." : data.error || "تعذر الاتصال بالخادم.";
      const aiMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        text: replyText,
        time: nowTime(),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? { ...c, messages: [...c.messages, aiMsg], updatedAt: Date.now() }
            : c
        )
      );
    } catch {
      const errMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        text: "حدث خطأ في الشبكة. حاول مرة أخرى.",
        time: nowTime(),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConv.id
            ? { ...c, messages: [...c.messages, errMsg], updatedAt: Date.now() }
            : c
        )
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div dir="rtl" className="relative flex h-dvh w-full flex-col bg-[#0b0f14] text-gray-100">
      {/* Header */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/10 px-3">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="المحادثات السابقة"
          className="rounded-lg p-2 text-gray-300 hover:bg-white/10"
        >
          ☰
        </button>
        <span className="text-sm font-semibold tracking-wide">DEV AI</span>
        <button
          type="button"
          onClick={startNewChat}
          aria-label="محادثة جديدة"
          className="rounded-lg p-2 text-gray-300 hover:bg-white/10"
        >
          ＋
        </button>
      </header>

      {/* Sidebar Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <aside className="flex h-full w-72 flex-col border-l border-white/10 bg-[#11161d] p-3 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">المحادثات</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded px-2 py-1 text-gray-400 hover:bg-white/10"
              >
                ✕
              </button>
            </div>
            <button
              type="button"
              onClick={startNewChat}
              className="mb-3 w-full rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
            >
              + محادثة جديدة
            </button>
            <div className="flex-1 space-y-1 overflow-y-auto">
              {conversations.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-sm ${
                    c.id === activeId ? "bg-white/15 text-white" : "text-gray-300 hover:bg-white/5"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveId(c.id);
                      setDrawerOpen(false);
                    }}
                    className="flex-1 truncate text-right"
                  >
                    {c.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteChat(c.id)}
                    aria-label="حذف"
                    className="mr-2 text-xs text-gray-500 hover:text-red-400"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </aside>
          <div className="flex-1 bg-black/50" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Messages */}
      <main className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
        {activeConv?.messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === "user" ? "justify-start" : "justify-end"}`}
          >
            <div
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-blue-600 text-white"
                  : "bg-[#1a222d] text-gray-100"
              }`}
            >
              <div>{m.text}</div>
              <div className="mt-1 text-[10px] opacity-60">{m.time}</div>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-end">
            <div className="rounded-2xl bg-[#1a222d] px-3.5 py-2.5 text-sm text-gray-400">
              جاري الرد...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </main>

      {/* Bottom Full-Width Input Bar */}
      <form
        onSubmit={sendMessage}
        className="w-full shrink-0 border-t border-white/10 bg-[#0b0f14] p-2.5"
      >
        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((file, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs"
              >
                <span className="max-w-[140px] truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((prev) => prev.filter((_, idx) => idx !== i))
                  }
                  className="text-gray-400 hover:text-white"
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex w-full items-center gap-2 rounded-2xl bg-[#161d26] px-2 py-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="إرفاق ملف"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg text-gray-200 hover:bg-white/20"
          >
            +
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اكتب رسالة..."
            className="min-w-0 flex-1 bg-transparent px-1 text-sm text-white placeholder:text-gray-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || (!input.trim() && attachments.length === 0)}
            aria-label="إرسال"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm text-white disabled:opacity-40"
          >
            ➤
          </button>
        </div>
      </form>
    </div>
  );
}