import { NextRequest, NextResponse } from "next/server";

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  message?: string;
  attachmentName?: string | null;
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
      return NextResponse.json(
        { error: "صيغة JSON في الطلب غير صالحة." },
        { status: 400 }
      );
    }

    const message = (body.message ?? "").trim();
    const attachmentName = body.attachmentName ?? null;
    const history = Array.isArray(body.history) ? body.history : [];

    if (!message && !attachmentName) {
      return NextResponse.json(
        { error: "الرسالة أو المرفق مطلوب." },
        { status: 400 }
      );
    }

    const contents = history
      .filter((item) => item && typeof item.content === "string" && item.content.trim().length > 0)
      .slice(-20)
      .map((item) => ({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: item.content }],
      }));

    const latestPrompt = attachmentName
      ? `${message || "تم إرفاق ملف."}\n[اسم المرفق: ${attachmentName}]`
      : message;

    const lastItem = contents[contents.length - 1];
    if (!lastItem || lastItem.role !== "user" || lastItem.parts[0]?.text !== latestPrompt) {
      contents.push({
        role: "user",
        parts: [{ text: latestPrompt }],
      });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const geminiRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents,
        systemInstruction: {
          parts: [
            {
              text: "أجب بوضوح واختصار وبنفس لغة المستخدم. إذا ذكر المستخدم اسم مرفق دون محتوى الملف، وضّح أنك بحاجة لمحتوى الملف أو نصه لتحليله.",
            },
          ],
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return NextResponse.json(
        {
          error: "فشل الاتصال بواجهة Gemini API.",
          details: errText.slice(0, 500),
        },
        { status: geminiRes.status }
      );
    }

    const data = await geminiRes.json();
    const reply: string =
      data?.candidates?.[0]?.content?.parts
        ?.map((part: { text?: string }) => part?.text ?? "")
        .join("")
        .trim() || "لم أتمكن من توليد رد.";

    return NextResponse.json({ reply });
  } catch (err) {
    const details = err instanceof Error ? err.message : "خطأ غير متوقع";
    return NextResponse.json(
      { error: "حدث خطأ داخلي في الخادم.", details },
      { status: 500 }
    );
  }
}