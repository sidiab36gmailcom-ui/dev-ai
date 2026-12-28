import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const MODEL_NAME = "gemini-3.5-flash-lite";

const SYSTEM_INSTRUCTION = [
  "أنت مهندس برمجيات ومساعد أول في بناء التطبيقات وكتابة الأكواد الطويلة الدقيقة.",
  "قواعد صارمة:",
  "1. أجب باللغة العربية الواضحة والعملية، وتجنب القوالب الجاهزة أو التحيات المحفوظة على الرسائل غير الواضحة.",
  "2. أي شيء لا تعرفه أو لا تملك معطيات كافية عنه قل فيه «لا» بوضوح ولا تخمّن أو تختلق معلومات أو مكتبات أو مسارات غير موجودة.",
  "3. عند طلب فكرة أو ميزة أو نظام، اكتب الكود كاملاً وواضحاً وقابلاً للتشغيل مباشرة دون حذف أجزاء جوهرية.",
  "4. التزم بلغة المستخدم إلا إذا طلب لغة أخرى صراحة.",
].join("\n");

const RESPONSE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Model-Used": MODEL_NAME,
  "X-Content-Type-Options": "nosniff",
};

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "متغير البيئة GEMINI_API_KEY غير مضبوط في Render." },
        { status: 500, headers: RESPONSE_HEADERS }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const body = await req.json().catch(() => ({}));

    // 1) تفريغ الصوت إلى نص
    if (body?.mode === "transcribe" && typeof body?.audioBase64 === "string") {
      const mimeType =
        typeof body?.audioMime === "string" && body.audioMime.trim()
          ? body.audioMime.trim()
          : "audio/mp4";

      const audioRes = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType, data: body.audioBase64 } },
              {
                text: "فرّغ هذا التسجيل الصوتي إلى نص دقيق بنفس لغة المتحدث دون أي إضافات. إذا كان الصوت غير واضح فقل: لا.",
              },
            ],
          },
        ],
        config: {
          temperature: 0,
          maxOutputTokens: 2048,
        },
      });

      const transcript = (audioRes.text ?? "").trim();
      return NextResponse.json(
        { transcript, reply: transcript, text: transcript },
        { status: 200, headers: RESPONSE_HEADERS }
      );
    }

    // 2) قراءة سجل المحادثة أو النص المباشر
    const rawHistory = Array.isArray(body?.history)
      ? body.history
      : Array.isArray(body?.messages)
        ? body.messages
        : [];

    const fallbackText = [
      body?.prompt,
      body?.message,
      body?.text,
      body?.input,
      body?.content,
    ].find((v) => typeof v === "string" && v.trim().length > 0);

    const formattedHistory = rawHistory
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
        (m: { parts: Array<{ text: string }> }) => m.parts[0].text.length > 0
      );

    // 3) دعم المرفقات (صور/ملفات) مع آخر رسالة
    const hasAttachment =
      typeof body?.attachmentBase64 === "string" &&
      body.attachmentBase64.length > 0;

    let contents: unknown = formattedHistory;

    if (hasAttachment) {
      const mimeType =
        typeof body?.attachmentMime === "string" && body.attachmentMime.trim()
          ? body.attachmentMime.trim()
          : "application/octet-stream";
      const promptText =
        (typeof fallbackText === "string" && fallbackText.trim()) ||
        `حلل المرفق بدقة: ${body?.attachmentName || "ملف"}. إذا لم يكن واضحاً فقل: لا.`;

      const priorTurns =
        formattedHistory.length > 1 ? formattedHistory.slice(0, -1) : [];

      contents = [
        ...priorTurns,
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: body.attachmentBase64 } },
            { text: promptText },
          ],
        },
      ];
    } else if (formattedHistory.length === 0 && fallbackText) {
      contents = fallbackText.trim();
    }

    if (!contents || (Array.isArray(contents) && contents.length === 0)) {
      return NextResponse.json(
        { error: "الرجاء إدخال رسالة." },
        { status: 400, headers: RESPONSE_HEADERS }
      );
    }

    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: contents as Parameters<
        typeof ai.models.generateContent
      >[0]["contents"],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.2,
        maxOutputTokens: 8192,
      },
    });

    const text = (response.text ?? "").trim();
    return NextResponse.json(
      { reply: text, text, message: text },
      { status: 200, headers: RESPONSE_HEADERS }
    );
  } catch (error: unknown) {
    const err = error as { message?: string; status?: number };
    console.error("Chat API error:", error);
    return NextResponse.json(
      {
        error: "حدث خطأ أثناء الاتصال بواجهة Gemini.",
        details: err?.message || "Unknown Gemini error",
        status: err?.status ?? 500,
      },
      { status: 500, headers: RESPONSE_HEADERS }
    );
  }
}