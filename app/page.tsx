"use client";

import { useState, ChangeEvent, FormEvent } from "react";

type ImagePartInput = {
  base64: string;
  mimeType: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  images?: ImagePartInput[];
};

export default function HomePage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "مرحباً! أنا DEV AI، مساعدك البرمجي الخاص. أخبرني بفكرة مشروعك أو أرسل صورة.",
    },
  ]);
  const [input, setInput] = useState("");
  const [images, setImages] = useState<ImagePartInput[]>([]);
  const [loading, setLoading] = useState(false);

  const handleImageChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const converted: ImagePartInput[] = [];

    for (const file of Array.from(files)) {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      converted.push({
        base64,
        mimeType: file.type || "image/jpeg",
      });
    }

    setImages((prev) => [...prev, ...converted]);
    e.target.value = "";
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && images.length === 0) || loading) return;

    const userMessage: ChatMessage = {
      role: "user",
      content: input.trim(),
      images: images.length > 0 ? images : undefined,
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setImages([]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "فشل الاتصال بالخادم.");
      }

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

  return (
    <main dir="rtl" className="min-h-screen bg-white text-slate-900 flex flex-col p-4 max-w-2xl mx-auto">
      <header className="border-b pb-3 mb-4">
        <h1 className="text-2xl font-bold text-sky-600">DEV AI</h1>
        <p className="text-sm text-slate-600">مساعدك الذكي لهندسة البرمجيات</p>
      </header>

      <section className="flex-1 space-y-3 overflow-y-auto mb-4">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`rounded-xl p-3 text-sm whitespace-pre-wrap ${
              msg.role === "user"
                ? "bg-sky-600 text-white mr-8"
                : "bg-slate-900 text-white ml-8"
            }`}
          >
            {msg.content && <p>{msg.content}</p>}
            {msg.images && msg.images.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {msg.images.map((img, i) => (
                  <img
                    key={i}
                    src={img.base64}
                    alt="مرفق"
                    className="h-24 w-24 object-cover rounded-lg border border-white/20"
                  />
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="bg-slate-100 text-slate-700 rounded-xl p-3 text-sm w-fit">
            جاري التفكير...
          </div>
        )}
      </section>

      {images.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {images.map((img, idx) => (
            <div key={idx} className="relative">
              <img
                src={img.base64}
                alt="معاينة"
                className="h-16 w-16 object-cover rounded-lg border"
              />
              <button
                type="button"
                onClick={() => removeImage(idx)}
                className="absolute -top-1 -left-1 bg-red-600 text-white rounded-full w-5 h-5 text-xs"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2 items-center">
        <button
          type="submit"
          disabled={loading}
          className="bg-sky-600 text-white px-4 py-3 rounded-xl font-medium disabled:opacity-50"
        >
          إرسال
        </button>

        <label className="bg-slate-200 text-slate-800 px-3 py-3 rounded-xl cursor-pointer text-sm">
          صورة
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handleImageChange}
            className="hidden"
          />
        </label>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="اكتب فكرة مشروعك هنا..."
          className="flex-1 bg-slate-900 text-white rounded-xl px-4 py-3 outline-none"
        />
      </form>
    </main>
  );
}