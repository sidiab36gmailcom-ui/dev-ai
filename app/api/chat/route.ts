import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// يقرأ النموذج من متغيرات البيئة في Vercel، وإذا لم تضعه يستخدم هذا الافتراضي
const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function POST(req: Request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY غير مضبوط في متغيرات البيئة." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const messages = Array.isArray(body?.messages)
      ? (body.messages as ChatMessage[])
      : [];

    if (messages.length === 0) {
      return NextResponse.json(
        { error: "لم يتم إرسال أي رسائل." },
        { status: 400 }
      );
    }

    const contents = messages.map((msg) => ({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: msg.content }],
    }));

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents,
      config: {
        systemInstruction:
          "أنت DEV AI، مساعد ذكي لهندسة البرمجيات. أجب بوضوح واختصار وبلغة المستخدم.",
      },
    });

    const reply = response.text?.trim();

    if (!reply) {
      return NextResponse.json(
        { error: "لم يرجع النموذج نصاً." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply });
  } catch (error) {
    console.error("API /api/chat error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "حدث خطأ غير متوقع في الخادم.",
      },
      { status: 500 }
    );
  }
}