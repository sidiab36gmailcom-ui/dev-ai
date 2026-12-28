import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "مفتاح GEMINI_API_KEY غير مضبوط في متغيرات البيئة." },
        { status: 500 }
      );
    }

    const { message, history = [], attachments = [] } = await req.json();
    const ai = new GoogleGenAI({ apiKey });

    const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];

    for (const file of attachments) {
      if (file.data && file.mimeType) {
        parts.push({
          inlineData: {
            data: file.data,
            mimeType: file.mimeType,
          },
        });
      }
    }

    if (message?.trim()) {
      parts.push({ text: message.trim() });
    }

    if (parts.length === 0) {
      return NextResponse.json({ error: "الرسالة فارغة." }, { status: 400 });
    }

    const contents = [
      ...history.map((m: { role: string; text: string }) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.text }],
      })),
      { role: "user", parts },
    ];

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
    });

    return NextResponse.json({ reply: response.text ?? "" });
  } catch (err) {
    console.error("Gemini API error:", err);
    return NextResponse.json(
      { error: "حدث خطأ أثناء الاتصال بـ Gemini." },
      { status: 500 }
    );
  }
}