import { NextRequest, NextResponse } from "next/server";

type Provider = "gemini" | "openai" | "fal";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  mode?: "text" | "image";
  provider?: Provider;
  model?: string;
  messages?: IncomingMessage[];
  prompt?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const lastUserMessage =
      body.prompt?.trim() ||
      [...messages].reverse().find((m) => m.role === "user")?.content?.trim() ||
      "";

    if (!lastUserMessage) {
      return NextResponse.json(
        { error: "الرسالة أو النص المطلوب فارغ." },
        { status: 400 }
      );
    }

    const provider: Provider =
      body.provider || (body.mode === "image" ? "fal" : "gemini");

    if (provider === "fal") {
      return await handleFalImage(lastUserMessage, body.model);
    }

    if (provider === "openai") {
      return await handleOpenAI(messages, lastUserMessage, body.model);
    }

    return await handleGemini(messages, lastUserMessage, body.model);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "حدث خطأ غير متوقع في الخادم.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function handleGemini(
  messages: IncomingMessage[],
  prompt: string,
  model?: string
) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "متغير البيئة GEMINI_API_KEY غير مضبوط." },
      { status: 500 }
    );
  }

  const selectedModel = model || "gemini-2.5-flash";
  const contents =
    messages.length > 0
      ? messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        }))
      : [{ role: "user", parts: [{ text: prompt }] }];

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents }),
    }
  );

  const data = await res.json();
  if (!res.ok) {
    return NextResponse.json(
      { error: data?.error?.message || "فشل طلب Gemini." },
      { status: res.status }
    );
  }

  const reply =
    data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p.text || "")
      .join("") || "";

  return NextResponse.json({ provider: "gemini", reply });
}

async function handleOpenAI(
  messages: IncomingMessage[],
  prompt: string,
  model?: string
) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "متغير البيئة OPENAI_API_KEY غير مضبوط." },
      { status: 500 }
    );
  }

  const formattedMessages =
    messages.length > 0
      ? messages.map((m) => ({ role: m.role, content: m.content }))
      : [{ role: "user" as const, content: prompt }];

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || "gpt-4o-mini",
      messages: formattedMessages,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    return NextResponse.json(
      { error: data?.error?.message || "فشل طلب OpenAI." },
      { status: res.status }
    );
  }

  const reply = data?.choices?.[0]?.message?.content || "";
  return NextResponse.json({ provider: "openai", reply });
}

async function handleFalImage(prompt: string, model?: string) {
  const apiKey = process.env.FAL_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "متغير البيئة FAL_API_KEY غير مضبوط في Render." },
      { status: 500 }
    );
  }

  const endpoint = model || "fal-ai/flux/schnell";
  const res = await fetch(`https://fal.run/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Key ${apiKey}`,
    },
    body: JSON.stringify({ prompt }),
  });

  const data = await res.json();
  if (!res.ok) {
    return NextResponse.json(
      { error: data?.detail || data?.error || "فشل طلب fal.ai." },
      { status: res.status }
    );
  }

  const imageUrl = data?.images?.[0]?.url || data?.image?.url || null;
  return NextResponse.json({
    provider: "fal",
    imageUrl,
    raw: data,
  });
}