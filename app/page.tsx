"use client";

import React, { useEffect, useRef, useState } from "react";

interface Attachment {
  name: string;
  type: "image" | "file";
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  time: string;
  attachments?: Attachment[];
}

interface ChatSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: Message[];
}

const STORAGE_KEY = "dev_ai_chats_v1";

function getCurrentTime() {
  return new Date().toLocaleTimeString("ar-MA", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function createWelcomeChat(): ChatSession {
  return {
    id: Date.now().toString(),
    title: "محادثة جديدة",
    updatedAt: getCurrentTime(),
    messages: [
      {
        id: "welcome",
        role: "assistant",
        content:
          "مرحباً! أنا DEV AI، مساعدك الذكي لهندسة البرمجيات. اكتب رسالتك، أو اضغط على زر (+) لرفع صورة أو ملف، أو استخدم الميكروفون للتحدث وسأحوّل كلامك إلى نص وأرد عليك.",
        time: getCurrentTime(),
      },
    ],
  };
}

export default function DevAiWhatsAppStyle() {
  const [chats, setChats] = useState<ChatSession[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [input, setInput] = useState("");
  const [pendingFiles, setPendingFiles] = useState<Attachment[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  // تحميل المحادثات المحفوظة عند فتح التطبيق
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: ChatSession[] = JSON.parse(saved);
        if (parsed.length > 0) {
          setChats(parsed);
          setActiveChatId(parsed[0].id);
          return;
        }
      }
    } catch {
      // تجاهل أخطاء التخزين
    }
    const initial = createWelcomeChat();
    setChats([initial]);
    setActiveChatId(initial.id);
  }, []);

  // حفظ المحادثات تلقائياً عند أي تغيير
  useEffect(() => {
    if (chats.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
    }
  }, [chats]);

  // التمرير التلقائي لآخر رسالة
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chats, activeChatId, isLoading]);

  const activeChat = chats.find((c) => c.id === activeChatId) ?? chats[0];

  const handleNewChat = () => {
    const newChat = createWelcomeChat();
    setChats((prev) => [newChat, ...prev]);
    setActiveChatId(newChat.id);
    setDrawerOpen(false);
    setPlusMenuOpen(false);
    setPendingFiles([]);
    setInput("");
  };

  const handleDeleteChat = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const remaining = chats.filter((c) => c.id !== id);
    if (remaining.length === 0) {
      const fresh = createWelcomeChat();
      setChats([fresh]);
      setActiveChatId(fresh.id);
    } else {
      setChats(remaining);
      if (activeChatId === id) {
        setActiveChatId(remaining[0].id);
      }
    }
  };

  const handleFilesSelected = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "image" | "file"
  ) => {
    if (!e.target.files) return;
    const selected: Attachment[] = Array.from(e.target.files).map((f) => ({
      name: f.name,
      type,
    }));
    setPendingFiles((prev) => [...prev, ...selected]);
    setPlusMenuOpen(false);
    e.target.value = "";
  };

  // إرسال رسالة نصية إلى المحادثة والاتصال بالـ API
  const sendMessageText = async (
    textToSend: string,
    attachmentsToSend: Attachment[] = []
  ) => {
    const trimmed = textToSend.trim();
    if (!trimmed && attachmentsToSend.length === 0) return;
    if (!activeChat) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content: trimmed || "مرفقات مرسلة",
      time: getCurrentTime(),
      attachments:
        attachmentsToSend.length > 0 ? [...attachmentsToSend] : undefined,
    };

    // تحديث المحادثة بعنوان أول رسالة إن كانت جديدة
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== activeChat.id) return c;
        const isFirstUserMsg = !c.messages.some((m) => m.role === "user");
        return {
          ...c,
          title: isFirstUserMsg
            ? (trimmed || attachmentsToSend[0]?.name || "مشروع جديد").slice(0, 32)
            : c.title,
          updatedAt: userMsg.time,
          messages: [...c.messages, userMsg],
        };
      })
    );

    setInput("");
    setPendingFiles([]);
    setPlusMenuOpen(false);
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.content,
          attachments: attachmentsToSend.map((a) => a.name),
        }),
      });

      let replyText =
        "تم تجهيز الواجهة بنجاح، تأكد من وجود مسار /api/chat ومفتاح GEMINI_API_KEY في Vercel.";
      if (res.ok) {
        const data = await res.json();
        replyText = data.reply || data.text || replyText;
      }

      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: replyText,
        time: getCurrentTime(),
      };

      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChat.id
            ? { ...c, updatedAt: aiMsg.time, messages: [...c.messages, aiMsg] }
            : c
        )
      );
    } catch {
      const errMsg: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content:
          "تعذر الاتصال بالخادم (/api/chat). تأكد من أن مسار الـ API مرفوع ويعمل.",
        time: getCurrentTime(),
      };
      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChat.id
            ? { ...c, updatedAt: errMsg.time, messages: [...c.messages, errMsg] }
            : c
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  // تحويل الصوت إلى نص وإرساله تلقائياً كرسالة نصية
  const toggleVoiceToText = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => unknown;
      webkitSpeechRecognition?: new () => unknown;
    };
    const SpeechRecognition =
      w.SpeechRecognition || w.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("متصفحك لا يدعم تحويل الصوت إلى نص. جرّب Chrome أو Safari الحديث.");
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition: any = new SpeechRecognition();
    recognition.lang = "ar-SA";
    recognition.interimResults = true;
    recognition.continuous = false;

    let finalTranscript = "";

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript + " ";
        } else {
          interim += transcript;
        }
      }
      setInput((finalTranscript + interim).trim());
    };

    recognition.onend = () => {
      setIsListening(false);
      const text = finalTranscript.trim();
      if (text) {
        sendMessageText(text, pendingFiles);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  return (
    <div className="relative flex h-dvh w-full bg-[#0b141a] text-[#e9edef] overflow-hidden">
      {/* طبقة التعتيم عند فتح قائمة المحادثات */}
      {drawerOpen && (
        <button
          type="button"
          aria-label="إغلاق القائمة"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-30 bg-black/65 backdrop-blur-[1px]"
        />
      )}

      {/* قائمة المحادثات المحفوظة (بأسلوب Gemini) */}
      <aside
        className={`fixed inset-y-0 right-0 z-40 w-[82%] max-w-xs flex flex-col bg-[#0b0d10] border-l border-white/10 transition-transform duration-200 ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/10">
          <span className="text-base font-semibold">DEV AI</span>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="h-9 w-9 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-zinc-300"
          >
            ✕
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={handleNewChat}
            className="w-full flex items-center justify-center gap-2 rounded-full bg-[#00a884] hover:bg-[#02b992] text-[#0b141a] font-semibold text-sm py-2.5 transition"
          >
            <span>+</span>
            <span>محادثة جديدة</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-1">
          <p className="px-3 py-2 text-xs text-zinc-500">المحادثات المحفوظة</p>
          {chats.map((chat) => {
            const active = chat.id === activeChat?.id;
            return (
              <div
                key={chat.id}
                onClick={() => {
                  setActiveChatId(chat.id);
                  setDrawerOpen(false);
                }}
                className={`group flex items-center justify-between rounded-2xl px-3.5 py-3 cursor-pointer transition ${
                  active
                    ? "bg-[#1f2c34] border border-white/15 text-white"
                    : "text-zinc-300 hover:bg-white/5"
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm truncate">{chat.title}</p>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {chat.updatedAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteChat(chat.id, e)}
                  title="حذف المحادثة"
                  className="opacity-60 hover:opacity-100 text-xs text-zinc-400 hover:text-rose-400 px-1.5 py-1"
                >
                  حذف
                </button>
              </div>
            );
          })}
        </div>
      </aside>

      {/* شاشة المحادثة الرئيسية (بأسلوب واتساب / Meta AI) */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* الشريط العلوي */}
        <header className="flex items-center justify-between px-3 py-2.5 bg-[#121b22] border-b border-white/5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="المحادثات السابقة"
              className="h-9 w-9 flex items-center justify-center rounded-full bg-[#1f2c34] hover:bg-[#2a3942] text-zinc-100 text-lg"
            >
              ☰
            </button>
            <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-indigo-500 via-purple-500 to-cyan-400 flex items-center justify-center text-xs font-bold text-white shrink-0">
              AI
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h1 className="text-sm font-semibold text-white truncate">
                  DEV AI
                </h1>
                <span className="text-[#53bdeb] text-xs">✓</span>
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                {activeChat?.title || "مساعدك الذكي"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleNewChat}
            title="محادثة جديدة"
            className="h-9 w-9 flex items-center justify-center rounded-full bg-[#1f2c34] hover:bg-[#2a3942] text-zinc-100 text-base"
          >
            ✎
          </button>
        </header>

        {/* منطقة الرسائل */}
        <main className="chat-wallpaper flex-1 overflow-y-auto px-3 py-4">
          <div className="mx-auto max-w-2xl space-y-2.5">
            <div className="flex justify-center">
              <span className="rounded-lg bg-[#182229] px-3 py-1 text-[11px] text-zinc-400">
                اليوم
              </span>
            </div>

            {activeChat?.messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? "justify-start" : "justify-end"}`}
                >
                  <div
                    className={`relative max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm ${
                      isUser
                        ? "bg-[#005c4b] text-[#e9edef] rounded-tr-sm"
                        : "bg-[#202c33] text-[#e9edef] rounded-tl-sm"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {msg.attachments.map((att, idx) => (
                          <span
                            key={`${att.name}-${idx}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-black/25 px-2 py-1 text-[11px] text-zinc-200"
                          >
                            {att.type === "image" ? "🖼️" : "📄"} {att.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/60">
                      <span>{msg.time}</span>
                      {isUser && <span className="text-[#53bdeb]">✓✓</span>}
                    </div>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex justify-end">
                <div className="rounded-2xl bg-[#202c33] px-3.5 py-2 text-xs text-zinc-400">
                  جاري الكتابة...
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </main>

        {/* شريط الإدخال السفلي بأسلوب واتساب */}
        <footer className="relative bg-[#0b141a] px-2.5 py-2">
          {/* معاينة المرفقات قبل الإرسال */}
          {pendingFiles.length > 0 && (
            <div className="mx-auto max-w-2xl mb-2 flex flex-wrap gap-1.5 px-1">
              {pendingFiles.map((file, idx) => (
                <span
                  key={`${file.name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1f2c34] border border-white/10 px-3 py-1 text-xs text-zinc-200"
                >
                  <span>{file.type === "image" ? "🖼️" : "📄"}</span>
                  <span className="max-w-[140px] truncate">{file.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingFiles((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="text-zinc-400 hover:text-white"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* القائمة المنبثقة لزر (+) */}
          {plusMenuOpen && (
            <div className="absolute bottom-16 right-3 z-30 w-48 rounded-2xl bg-[#233138] border border-white/10 shadow-2xl p-1.5 space-y-1">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-zinc-100 hover:bg-white/10 transition"
              >
                <span>🖼️</span>
                <span>رفع صورة</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-zinc-100 hover:bg-white/10 transition"
              >
                <span>📄</span>
                <span>رفع ملف</span>
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-zinc-100 hover:bg-white/10 transition"
              >
                <span>📷</span>
                <span>التقاط بالكاميرا</span>
              </button>
            </div>
          )}

          {/* مدخلات الملفات المخفية */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => handleFilesSelected(e, "image")}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={(e) => handleFilesSelected(e, "file")}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => handleFilesSelected(e, "image")}
            className="hidden"
          />

          <div className="mx-auto max-w-2xl flex items-end gap-2">
            {/* زر (+) */}
            <button
              type="button"
              onClick={() => setPlusMenuOpen((prev) => !prev)}
              aria-label="إرفاق"
              className="h-11 w-11 shrink-0 rounded-full bg-[#1f2c34] hover:bg-[#2a3942] text-2xl font-light text-zinc-200 flex items-center justify-center transition"
            >
              {plusMenuOpen ? "×" : "+"}
            </button>

            {/* حقل كتابة الرسالة */}
            <div className="flex-1 flex items-center rounded-full bg-[#2a3942] px-4 py-1.5 min-h-11">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    sendMessageText(input, pendingFiles);
                  }
                }}
                placeholder={
                  isListening ? "جاري الاستماع لكلامك..." : "اكتب رسالة..."
                }
                className="w-full bg-transparent text-sm text-[#e9edef] placeholder:text-zinc-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                aria-label="الكاميرا"
                className="mr-2 text-lg text-zinc-300 hover:text-white"
              >
                📷
              </button>
            </div>

            {/* زر الإرسال أو الميكروفون الأخضر */}
            {input.trim() || pendingFiles.length > 0 ? (
              <button
                type="button"
                onClick={() => sendMessageText(input, pendingFiles)}
                aria-label="إرسال"
                className="h-11 w-11 shrink-0 rounded-full bg-[#00a884] hover:bg-[#02b992] text-[#0b141a] text-lg font-bold flex items-center justify-center transition"
              >
                ➤
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleVoiceToText}
                aria-label="تحويل الصوت إلى نص"
                className={`h-11 w-11 shrink-0 rounded-full flex items-center justify-center text-lg transition ${
                  isListening
                    ? "bg-rose-500 text-white animate-pulse"
                    : "bg-[#00a884] hover:bg-[#02b992] text-[#0b141a]"
                }`}
              >
                🎙️
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}