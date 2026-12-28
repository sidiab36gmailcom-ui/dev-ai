import { NextRequest, NextResponse } from "next/server";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  mode?: string;
  message?: string;
  attachmentName?: string | null;
  attachmentBase64?: string | null;
  attachmentMime?: string | null;
  audioBase64?: string | null;
  audioMime?: string | null;
  history?: IncomingMessage[];
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "مفتاح GEMINI_API_KEY غير مضبوط في متغيرات البيئة." },
        { status: 500 }
      );
    }

    let body: ChatRequestBody;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "صيغة JSON غير صالحة." }, { status: 400 });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    if (body.mode === "transcribe" && body.audioBase64) {
      const geminiRes = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  inlineData: {
                    mimeType: body.audioMime || "audio/mp4",
                    data: body.audioBase64,
                  },
                },
                {
                  text: "فرّغ هذا التسجيل الصوتي إلى نص فقط بنفس لغة المتحدث دون أي شرح أو إضافات.",
                },
              ],
            },
          ],
        }),
      });

      if (!geminiRes.ok) {
        const errText = await geminiRes.text();
        return NextResponse.json(
          { error: "فشل تفريغ الصوت.", details: errText.slice(0, 400) },
          { status: geminiRes.status }
        );
      }

      const data = await geminiRes.json();
      const transcript =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p?.text ?? "")
          .join("")
          .trim() || "";

      return NextResponse.json({ transcript });
    }

    const message = (body.message ?? "").trim();
    const history = Array.isArray(body.history) ? body.history : [];

    const contents = history
      .filter((m) => m && typeof m.content === "string" && m.content.trim().length > 0)
      .slice(-20)
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

    const parts: Array<Record<string, unknown>> = [];
    if (body.attachmentBase64) {
      parts.push({
        inlineData: {
          mimeType: body.attachmentMime || "application/octet-stream",
          data: body.attachmentBase64,
        },
      });
    }
    parts.push({ text: message || "تم إرفاق ملف." });

    const last = contents[contents.length - 1];
    if (!last || last.role !== "user") {
      contents.push({ role: "user", parts });
    } else if (body.attachmentBase64) {
      contents[contents.length - 1] = { role: "user", parts };
    }

    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return NextResponse.json(
        { error: "فشل الاتصال بواجهة Gemini API.", details: errText.slice(0, 400) },
        { status: geminiRes.status }
      );
    }

    const data = await geminiRes.json();
    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p?.text ?? "")
        .join("")
        .trim() || "لم أتمكن من توليد رد.";

    return NextResponse.json({ reply });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "خطأ داخلي في الخادم." },
      { status: 500 }
    );
  }
}