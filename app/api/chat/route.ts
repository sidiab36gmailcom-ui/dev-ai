import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "متغير البيئة GEMINI_API_KEY غير مضبوط في Render." },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const body = await req.json().catch(() => ({}));
    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];

    const fallbackText = [
      body?.prompt,
      body?.message,
      body?.text,
      body?.input,
      body?.content,
    ].find((v) => typeof v === "string" && v.trim().length > 0);

    const contents =
      rawMessages.length > 0
        ? rawMessages
            .map(
              (msg: {
                role?: string;
                content?: unknown;
                text?: unknown;
                parts?: Array<{ text?: string }>;
              }) => {
                const text =
                  typeof msg?.content === "string"
                    ? msg.content
                    : typeof msg?.text === "string"
                      ? msg.text
                      : Array.isArray(msg?.parts)
                        ? msg.parts.map((p) => p?.text ?? "").join("")
                        : "";
                return {
                  role:
                    msg?.role === "assistant" || msg?.role === "model"
                      ? "model"
                      : "user",
                  parts: [{ text: text.trim() }],
                };
              }
            )
            .filter(
              (m: { parts: Array<{ text: string }> }) =>
                m.parts[0].text.length > 0
            )
        : fallbackText
          ? fallbackText.trim()
          : "";

    if (!contents || (Array.isArray(contents) && contents.length === 0)) {
      return NextResponse.json(
        { error: "الرجاء إدخال رسالة." },
        { status: 400 }
      );
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents,
    });

    const text = response.text ?? "";
    return NextResponse.json({ reply: text, text, message: text });
  } catch (error: unknown) {
    const err = error as { message?: string; status?: number };
    console.error("Chat API error:", error);
    return NextResponse.json(
      {
        error: "حدث خطأ أثناء الاتصال بواجهة Gemini.",
        details: err?.message || "Unknown Gemini error",
        status: err?.status ?? 500,
      },
      { status: 500 }
    );
  }
}