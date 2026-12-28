"use client";

import React, { useState, useRef, useEffect } from "react";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachmentName?: string | null;
  timestamp: string;
}

const STORAGE_KEY = "v_aiweb_chat_messages_v1";

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  // تحميل الرسائل المحفوظة عند فتح الصفحة (يبقى حتى بعد ساعات)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setMessages(parsed);
        }
      }
    } catch {
      // تجاهل أخطاء التخزين المحلي
    } finally {
      setHydrated(true);
    }
  }, []);

  // حفظ الرسائل تلقائياً عند كل تحديث
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // تجاهل امتلاء التخزين
    }
  }, [messages, hydrated]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, isTranscribing]);

  const nowTime = () =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const fileToBase64 = (file: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || "");
        const comma = res.indexOf(",");
        resolve(comma >= 0 ? res.slice(comma + 1) : res);
      };
      reader.onerror = () => reject(new Error("تعذر قراءة الملف."));
      reader.readAsDataURL(file);
    });

  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (file) setAttachment(file);
    setMenuOpen(false);
    e.target.value = "";
  };

  const handleClearChat = () => {
    setMessages([]);
    setError(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // تجاهل
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if ((!text && !attachment) || isLoading || isTranscribing) return;

    setError(null);
    setMenuOpen(false);

    const fileToSend = attachment;
    const userMsg: ChatMessage = {
      id: `${Date.now()}-u`,
      role: "user",
      content: text || (fileToSend ? `مرفق: ${fileToSend.name}` : ""),
      attachmentName: fileToSend?.name ?? null,
      timestamp: nowTime(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setAttachment(null);
    setIsLoading(true);

    try {
      let attachmentBase64: string | null = null;
      let attachmentMime: string | null = null;
      if (fileToSend) {
        attachmentBase64 = await fileToBase64(fileToSend);
        attachmentMime = fileToSend.type || "application/octet-stream";
      }

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Client-App": "v-aiweb",
        },
        body: JSON.stringify({
          message: userMsg.content,
          attachmentName: fileToSend?.name ?? null,
          attachmentBase64,
          attachmentMime,
          history: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || errData?.details || `HTTP ${res.status}`);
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
      setError(
        err instanceof Error ? err.message : "تعذر الحصول على رد من الخادم."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const transcribeAudioBlob = async (blob: Blob) => {
    setIsTranscribing(true);
    setError(null);
    try {
      const audioBase64 = await fileToBase64(blob);
      const cleanMime =
        (blob.type || "audio/mp4").split(";")[0].trim() || "audio/mp4";

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Client-App": "v-aiweb",
        },
        body: JSON.stringify({
          mode: "transcribe",
          audioBase64,
          audioMime: cleanMime,
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || data?.details || `HTTP ${res.status}`);
      }

      const transcript = String(data?.transcript ?? data?.reply ?? "").trim();
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      } else {
        setError(
          "لم يرجع السيرفر نصاً. تحقق من GEMINI_API_KEY في Render."
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "تعذر تفريغ الصوت إلى نص."
      );
    } finally {
      setIsTranscribing(false);
    }
  };

  const toggleVoiceToText = async () => {
    if (isLoading || isTranscribing) return;

    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      if (
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        setError("المتصفح لا يدعم تسجيل الصوت.");
        return;
      }

      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = ["audio/mp4", "audio/webm", "audio/ogg"].find((m) =>
        MediaRecorder.isTypeSupported(m)
      );
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || preferredMime || "audio/mp4",
        });
        if (blob.size > 0) {
          await transcribeAudioBlob(blob);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setError("تم رفض إذن الميكروفون أو تعذر بدء التسجيل.");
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
        position: "relative",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 14px",
          backgroundColor: "#111b21",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          fontSize: "14px",
          flexShrink: 0,
        }}
      >
        <span style={{ fontWeight: 700 }}>Gemini Chat</span>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClearChat}
            style={{
              background: "#202c33",
              color: "#fca5a5",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: "9999px",
              padding: "4px 12px",
              fontSize: "12px",
              cursor: "pointer",
            }}
          >
            مسح المحادثة
          </button>
        )}
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handlePickFile}
        style={{ display: "none" }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,.zip"
        onChange={handlePickFile}
        style={{ display: "none" }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handlePickFile}
        style={{ display: "none" }}
      />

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
              {msg.attachmentName && (
                <div
                  style={{ fontSize: "12px", opacity: 0.9, marginBottom: "4px" }}
                >
                  {msg.attachmentName}
                </div>
              )}
              {msg.content && <div dir="auto">{msg.content}</div>}
              <div
                style={{
                  fontSize: "10px",
                  opacity: 0.65,
                  textAlign: "right",
                  marginTop: "4px",
                }}
              >
                {msg.timestamp}
              </div>
            </div>
          </div>
        ))}

        {(isLoading || isTranscribing) && (
          <div
            style={{ fontSize: "13px", color: "#8696a0", paddingInline: "6px" }}
          >
            {isTranscribing ? "جاري تحويل الصوت إلى نص..." : "..."}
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

      {attachment && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "6px 14px",
            backgroundColor: "#142026",
            borderTop: "1px solid rgba(255,255,255,0.08)",
            fontSize: "13px",
          }}
        >
          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {attachment.name}
          </span>
          <button
            type="button"
            onClick={() => setAttachment(null)}
            style={{
              background: "transparent",
              color: "#fca5a5",
              border: "none",
              fontSize: "16px",
              cursor: "pointer",
              paddingInlineStart: "10px",
            }}
          >
            ✕
          </button>
        </div>
      )}

      {menuOpen && (
        <div
          style={{
            position: "absolute",
            bottom: "calc(76px + env(safe-area-inset-bottom))",
            right: "12px",
            backgroundColor: "#202c33",
            border: "1px solid rgba(255,255,255,0.14)",
            borderRadius: "16px",
            padding: "8px",
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            zIndex: 30,
            minWidth: "170px",
            boxShadow: "0 10px 25px rgba(0,0,0,0.45)",
          }}
        >
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            style={{
              padding: "10px 14px",
              borderRadius: "10px",
              border: "none",
              background: "transparent",
              color: "#fff",
              textAlign: "right",
              fontSize: "14px",
              cursor: "pointer",
            }}
          >
            رفع الصور
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={{
              padding: "10px 14px",
              borderRadius: "10px",
              border: "none",
              background: "transparent",
              color: "#fff",
              textAlign: "right",
              fontSize: "14px",
              cursor: "pointer",
            }}
          >
            رفع الملفات
          </button>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            style={{
              padding: "10px 14px",
              borderRadius: "10px",
              border: "none",
              background: "transparent",
              color: "#fff",
              textAlign: "right",
              fontSize: "14px",
              cursor: "pointer",
            }}
          >
            الكاميرا
          </button>
        </div>
      )}

      <form
        onSubmit={handleSend}
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: "8px",
          padding: "10px 12px calc(12px + env(safe-area-inset-bottom))",
          backgroundColor: "#111b21",
          borderTop: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="إضافة"
          style={{
            width: "52px",
            height: "52px",
            borderRadius: "9999px",
            backgroundColor: "#202c33",
            color: "#e9edef",
            border: "1px solid rgba(255,255,255,0.12)",
            fontSize: "26px",
            lineHeight: 1,
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          +
        </button>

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
          disabled={isLoading || isTranscribing || (!input.trim() && !attachment)}
          style={{
            height: "52px",
            padding: "0 18px",
            borderRadius: "9999px",
            backgroundColor: "#00a884",
            color: "#0b141a",
            fontWeight: 700,
            fontSize: "15px",
            border: "none",
            cursor: "pointer",
            flexShrink: 0,
            opacity:
              isLoading || isTranscribing || (!input.trim() && !attachment)
                ? 0.55
                : 1,
          }}
        >
          إرسال
        </button>

        <button
          type="button"
          onClick={toggleVoiceToText}
          disabled={isLoading || isTranscribing}
          aria-label="تحويل الصوت إلى نص"
          style={{
            width: "52px",
            height: "52px",
            borderRadius: "9999px",
            backgroundColor: isRecording ? "#dc2626" : "#202c33",
            color: "#ffffff",
            border: "1px solid rgba(255,255,255,0.14)",
            fontSize: "20px",
            cursor: "pointer",
            flexShrink: 0,
          }}
        >
          {isRecording ? "■" : "🎙"}
        </button>
      </form>
    </div>
  );
}