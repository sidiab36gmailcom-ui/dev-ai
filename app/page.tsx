"use client";

import { useState, useRef, ChangeEvent, FormEvent } from "react";

type ImagePartInput = {
  base64: string;
  mimeType: string;
};

type AudioPartInput = {
  base64: string;
  mimeType: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  images?: ImagePartInput[];
  audio?: AudioPartInput;
  fileName?: string;
};

export default function HomePage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "مرحباً! أنا DEV AI، مساعدك البرمجي الخاص. أرسل نصاً أو صورة أو تسجيلاً صوتياً.",
    },
  ]);
  const [input, setInput] = useState("");
  const [images, setImages] = useState<ImagePartInput[]>([]);
  const [docText, setDocText] = useState<{ name: string; content: string } | null>(null);
  const [audio, setAudio] = useState<AudioPartInput | null>(null);
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const fileToBase64 = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleImageFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const converted: ImagePartInput[] = [];
    for (const file of Array.from(files)) {
      const base64 = await fileToBase64(file);
      converted.push({ base64, mimeType: file.type || "image/jpeg" });
    }
    setImages((prev) => [...prev, ...converted]);
    e.target.value = "";
  };

  const handleDocFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setDocText({ name: file.name, content: text.slice(0, 12000) });
    e.target.value = "";
  };

  const toggleRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => {
          setAudio({
            base64: String(reader.result || ""),
            mimeType: blob.type || "audio/webm",
          });
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      alert("تعذر الوصول إلى الميكروفون.");
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && images.length === 0 && !audio && !docText) || loading) return;

    const combinedText = [
      input.trim(),
      docText ? `[ملف: ${docText.name}]\n${docText.content}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const userMsg: ChatMessage = {
      role: "user",
      content: combinedText || (audio ? "رسالة صوتية" : ""),
      images: images.length > 0 ? images : undefined,
      audio: audio || undefined,
      fileName: docText?.name,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setImages([]);
    setAudio(null);
    setDocText(null);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
            images: m.images,
            audio: m.audio,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "فشل الاتصال بالخادم.");

      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.reply || "لم يتم استلام رد." },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: err instanceof Error ? err.message : "حدث خطأ غير متوقع.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const hasContentToSend = Boolean(input.trim() || images.length > 0 || audio || docText);

  return (
    <div dir="rtl" className="min-h-screen bg-[#0b141a] text-[#e9edef] flex flex-col">
      {/* شريط علوي */}
      <header className="sticky top-0 z-10 flex items-center justify-between bg-[#202c33] px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#00a884] text-[#111b21] font-bold flex items-center justify-center">
            AI
          </div>
          <div>
            <h1 className="font-semibold text-base leading-tight">DEV AI</h1>
            <p className="text-xs text-[#8696a0]">مساعدك الذكي لهندسة البرمجيات</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            setMessages([
              {
                role: "assistant",
                content: "تم بدء محادثة جديدة.",
              },
            ])
          }
          className="text-xs bg-[#111b21] px-3 py-1.5 rounded-full text-[#aebac1]"
        >
          محادثة جديدة
        </button>
      </header>

      {/* منطقة المحادثة */}
      <main className="flex-1 overflow-y-auto px-3 py-4 space-y-3 max-w-3xl w-full mx-auto">
        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === "user" ? "justify-start" : "justify-end"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                msg.role === "user"
                  ? "bg-[#005c4b] text-[#e9edef]"
                  : "bg-[#202c33] text-[#e9edef]"
              }`}
            >
              {msg.fileName && (
                <div className="mb-1.5 text-xs bg-black/25 px-2.5 py-1 rounded-lg">
                  📄 {msg.fileName}
                </div>
              )}
              {msg.images && msg.images.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {msg.images.map((img, idx) => (
                    <img
                      key={idx}
                      src={img.base64}
                      alt="مرفق"
                      className="w-32 h-32 object-cover rounded-xl"
                    />
                  ))}
                </div>
              )}
              {msg.audio && (
                <audio controls src={msg.audio.base64} className="mb-2 max-w-full" />
              )}
              {msg.content && <p>{msg.content}</p>}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-end">
            <div className="bg-[#202c33] text-[#8696a0] rounded-2xl px-4 py-2 text-sm">
              يكتب الآن...
            </div>
          </div>
        )}
      </main>

      {/* معاينة المرفقات قبل الإرسال */}
      {(images.length > 0 || audio || docText) && (
        <div className="bg-[#111b21] border-t border-white/10 px-3 py-2 flex flex-wrap gap-2 items-center max-w-3xl w-full mx-auto">
          {images.map((img, idx) => (
            <div key={idx} className="relative">
              <img src={img.base64} alt="معاينة" className="w-14 h-14 object-cover rounded-lg" />
              <button
                type="button"
                onClick={() => setImages((p) => p.filter((_, i) => i !== idx))}
                className="absolute -top-1 -left-1 bg-red-600 text-white w-5 h-5 rounded-full text-xs"
              >
                ×
              </button>
            </div>
          ))}
          {docText && (
            <span className="text-xs bg-[#202c33] px-2.5 py-1.5 rounded-lg">
              📄 {docText.name}{" "}
              <button type="button" onClick={() => setDocText(null)} className="text-red-400 mr-1">
                ×
              </button>
            </span>
          )}
          {audio && (
            <span className="text-xs bg-[#202c33] px-2.5 py-1.5 rounded-lg">
              🎤 تسجيل صوتي جاهز{" "}
              <button type="button" onClick={() => setAudio(null)} className="text-red-400 mr-1">
                ×
              </button>
            </span>
          )}
        </div>
      )}

      {/* شريط الإدخال السفلي */}
      <form
        onSubmit={handleSubmit}
        className="sticky bottom-0 bg-[#111b21] border-t border-white/10 px-2.5 py-2"
      >
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <div className="flex-1 flex items-center gap-1.5 bg-[#2a3942] rounded-full px-3 py-1.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اكتب رسالة..."
              className="flex-1 bg-transparent text-sm outline-none text-[#e9edef] placeholder:text-[#8696a0]"
            />

            {/* كاميرا */}
            <label className="cursor-pointer p-1.5 text-[#aebac1] hover:text-white" title="كاميرا">
              📷
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageFiles}
                className="hidden"
              />
            </label>

            {/* معرض الصور */}
            <label className="cursor-pointer p-1.5 text-[#aebac1] hover:text-white" title="صور">
              🖼️
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageFiles}
                className="hidden"
              />
            </label>

            {/* مستند */}
            <label className="cursor-pointer p-1.5 text-[#aebac1] hover:text-white" title="ملف">
              📎
              <input
                type="file"
                accept=".txt,.md,.json,.csv,.log"
                onChange={handleDocFile}
                className="hidden"
              />
            </label>
          </div>

          {/* زر التسجيل الصوتي أو الإرسال */}
          {hasContentToSend ? (
            <button
              type="submit"
              disabled={loading}
              className="w-11 h-11 rounded-full bg-[#00a884] text-[#111b21] font-bold flex items-center justify-center disabled:opacity-50"
              title="إرسال"
            >
              ➤
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleRecording}
              className={`w-11 h-11 rounded-full font-bold flex items-center justify-center ${
                recording ? "bg-red-600 text-white animate-pulse" : "bg-[#00a884] text-[#111b21]"
              }`}
              title="تسجيل صوتي"
            >
              {recording ? "■" : "🎤"}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
