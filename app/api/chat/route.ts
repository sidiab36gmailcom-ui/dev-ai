import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

type ImagePartInput = {
  base64: string;
  mimeType: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  images?: ImagePartInput[];
};

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-2.5-flash";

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

    const contents = messages.map((msg) => {
      const parts: Array<
        | { text: string }
        | { inlineData: { data: string; mimeType: string } }
      > = [];

      if (msg.content && msg.content.trim().length > 0) {
        parts.push({ text: msg.content });
      }

      if (Array.isArray(msg.images)) {
        for (const img of msg.images) {
          if (img?.base64 && img?.mimeType) {
            const cleanBase64 = img.base64.includes(",")
              ? img.base64.split(",")[1]
              : img.base64;

            parts.push({
              inlineData: {
                data: cleanBase64,
                mimeType: img.mimeType,
              },
            });
          }
        }
      }

      if (parts.length === 0) {
        parts.push({ text: "" });
      }

      return {
        role: msg.role === "assistant" ? "model" : "user",
        parts,
      };
    });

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
