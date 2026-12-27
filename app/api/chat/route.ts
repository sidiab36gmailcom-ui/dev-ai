import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const MODELS = ["gemini-2.5-flash", "gemini-2.5-pro"];

function needsSearch(prompt = "") {
  return /(اليوم|الآن|آخر|سعر|نتيجة|أخبار|إصدار|2025|2026|2027|موعد)/i.test(prompt);
}

async function quickSearch(query: string) {
  const url = process.env.SEARCH_API_URL;
  const key = process.env.SEARCH_API_KEY;
  if (!url || !key) return "";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ query, max_results: 4 }),
      signal: controller.signal,
    });
    if (!res.ok) return "";
    const data = await res.json();
    return (data.results || [])
      .map((r: { title?: string; content?: string }, i: number) => `[${i + 1}] ${r.title}: ${r.content}`)
      .join("\n");
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "أضف GEMINI_API_KEY في إعدادات Vercel ثم أعد النشر." },
      { status: 500 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) {
    return NextResponse.json({ error: "messages مطلوبة" }, { status: 400 });
  }

  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content || "";
  const searchContext = needsSearch(lastUser) ? await quickSearch(lastUser) : "";

  const contents = messages.map((m: { role: string; content: string }) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  if (searchContext) {
    contents.push({
      role: "user",
      parts: [{ text: `نتائج بحث سريعة:\n${searchContext}` }],
    });
  }

  const ai = new GoogleGenAI({ apiKey });
  let reply = "";
  let usedModel = MODELS[0];

  for (const model of MODELS) {
    usedModel = model;
    try {
      const res = await ai.models.generateContent({
        model,
        contents,
        config: {
          systemInstruction:
            "أنت مساعد برمجي وبحثي عملي. أجب مباشرة وقدم كوداً قابلاً للتنفيذ أولاً، واذكر حدود المعلومة بوضوح عند الحاجة.",
        },
      });
      reply = res.text || "";
      if (reply.trim().length > 10) break;
    } catch {
      continue;
    }
  }

  return NextResponse.json({ model: usedModel, usedSearch: Boolean(searchContext), reply });
}