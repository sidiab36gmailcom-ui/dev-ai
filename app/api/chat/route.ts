import { NextRequest, NextResponse } from "next/server";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  mode?: string;
  provider?: "gemini" | "openai" | "anthropic" | "deepseek";
  message?: string;
  attachmentName?: string | null;
  attachmentBase64?: string | null;
  attachmentMime?: string | null;
  audioBase64?: string | null;
  audioMime?: string | null;
  history?: IncomingMessage[];
}

interface ContentPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

async function transcribeWithGemini(apiKey: string, audioBase64: string, audioMime: string) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: audioMime || "audio/mp4", data: audioBase64 } },
            {
              text: "فرّغ هذا التسجيل الصوتي إلى نص فقط بنفس لغة المتحدث دون أي شرح أو إضافات.",
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText.slice(0, 300) || `Gemini HTTP ${res.status}`);
  }

  const data = await res.json();
  return (
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p?.text ?? "")
      .join("")
      .trim() || ""
  );
}

async function callGemini(
  apiKey: string,
  history: IncomingMessage[],
  message: string,
  attachmentBase64?: string | null,
  attachmentMime?: string | null
) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = history
    .filter((m) => m && typeof m.content === "string" && m.content.trim().length > 0)
    .slice(-20)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const parts: ContentPart[] = [];
  if (attachmentBase64) {
    parts.push({
      inlineData: { mimeType: attachmentMime || "application/octet-stream", data: attachmentBase64 },
    });
  }
  parts.push({ text: message || "تم إرفاق ملف." });

  const last = contents[contents.length - 1];
  if (!last || last.role !== "user") {
    contents.push({ role: "user", parts });
  } else if (attachmentBase64) {
    contents[contents.length - 1] = { role: "user", parts };
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents }),
  });

  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = await res.json();
  return (
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p?.text ?? "")
      .join("")
      .trim() || ""
  );
}

async function callOpenAICompatible(
  url: string,
  apiKey: string,
  model: string,
  history: IncomingMessage[],
  message: string
) {
  const messages = [
    ...history.slice(-20).map((m) => ({ role: m.role, content: m.content })),
    ...(history[history.length - 1]?.content === message
      ? []
      : [{ role: "user" as const, content: message }]),
  ];

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages }),
  });

  if (!res.ok) throw new Error(`Provider HTTP ${res.status}`);
  const data = await res.json();
  return String(data?.choices?.[0]?.message?.content ?? "").trim();
}

async function callAnthropic(
  apiKey: string,
  history: IncomingMessage[],
  message: string
) {
  const messages = [
    ...history.slice(-20).map((m) => ({ role: m.role, content: m.content })),
    ...(history[history.length - 1]?.content === message
      ? []
      : [{ role: "user" as const, content: message }]),
  ];

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest",
      max_tokens: 1024,
      messages,
    }),
  });

  if (!res.ok) throw new Error(`Claude HTTP ${res.status}`);
  const data = await res.json();
  const blocks = Array.isArray(data?.content) ? data.content : [];
  return blocks
    .map((b: { text?: string }) => b?.text ?? "")
    .join("")
    .trim();
}

export async function POST(req: NextRequest) {
  try {
    let body: ChatRequestBody;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "صيغة JSON غير صالحة." }, { status: 400 });
    }

    const geminiKey = process.env.GEMINI_API_KEY?.trim();

    if (body.mode === "transcribe" && body.audioBase64) {
      if (!geminiKey) {
        return NextResponse.json(
          { error: "مفتاح GEMINI_API_KEY غير مضبوط في متغيرات البيئة." },
          { status: 500 }
        );
      }
      const transcript = await transcribeWithGemini(
        geminiKey,
        body.audioBase64,
        body.audioMime || "audio/mp4"
      );
      return NextResponse.json({ transcript });
    }

    const message = (body.message ?? "").trim();
    const history = Array.isArray(body.history) ? body.history : [];
    const configuredOrder = (process.env.AI_PROVIDERS_ORDER || "gemini,openai,anthropic,deepseek")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const order = body.provider
      ? [body.provider, ...configuredOrder.filter((p) => p !== body.provider)]
      : configuredOrder;

    const errors: string[] = [];

    for (const provider of order) {
      try {
        if (provider === "gemini" && geminiKey) {
          const reply = await callGemini(
            geminiKey,
            history,
            message,
            body.attachmentBase64,
            body.attachmentMime
          );
          if (reply) return NextResponse.json({ reply, provider: "gemini" });
        }

        if (provider === "openai" && process.env.OPENAI_API_KEY?.trim()) {
          const reply = await callOpenAICompatible(
            "https://api.openai.com/v1/chat/completions",
            process.env.OPENAI_API_KEY.trim(),
            process.env.OPENAI_MODEL || "gpt-4o-mini",
            history,
            message
          );
          if (reply) return NextResponse.json({ reply, provider: "openai" });
        }

        if (provider === "deepseek" && process.env.DEEPSEEK_API_KEY?.trim()) {
          const reply = await callOpenAICompatible(
            "https://api.deepseek.com/chat/completions",
            process.env.DEEPSEEK_API_KEY.trim(),
            process.env.DEEPSEEK_MODEL || "deepseek-chat",
            history,
            message
          );
          if (reply) return NextResponse.json({ reply, provider: "deepseek" });
        }

        if (provider === "anthropic" && process.env.ANTHROPIC_API_KEY?.trim()) {
          const reply = await callAnthropic(
            process.env.ANTHROPIC_API_KEY.trim(),
            history,
            message
          );
          if (reply) return NextResponse.json({ reply, provider: "anthropic" });
        }
      } catch (err) {
        errors.push(`${provider}: ${err instanceof Error ? err.message : "خطأ"}`);
      }
    }

    if (!geminiKey && !process.env.OPENAI_API_KEY && !process.env.ANTHROPIC_API_KEY && !process.env.DEEPSEEK_API_KEY) {
      return NextResponse.json(
        { error: "مفتاح GEMINI_API_KEY غير مضبوط في متغيرات البيئة." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: "فشل جميع المزودين المتاحين.", details: errors.join(" | ") },
      { status: 502 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ داخلي في الخادم." },
      { status: 500 }
    );
  }
}