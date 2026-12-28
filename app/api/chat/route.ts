import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

export async function POST(req: NextRequest) {
  try {
    if (!apiKey || !ai) {
      return NextResponse.json(
        { error: "متغير البيئة GEMINI_API_KEY غير مضبوط في Render." },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";

    const contents =
      messages.length > 0
        ? messages.map((msg: { role?: string; content?: unknown }) => ({
            role: msg.role === "assistant" ? "model" : "user",
            parts: [{ text: String(msg.content ?? "") }],
          }))
        : prompt;

    if (!contents || (Array.isArray(contents) && contents.length === 0)) {
      return NextResponse.json(
        { error: "الرجاء إدخال رسالة." },
        { status: 400 }
      );
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
    });

    const text = response.text ?? "";
    return NextResponse.json({ reply: text, text });
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء الاتصال بواجهة Gemini." },
      { status: 500 }
    );
  }
}