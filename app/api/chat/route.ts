import OpenAI from "openai";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `
You are DEV AI, a senior software engineer
and full-stack coding assistant.

Your responsibilities:
- Understand ideas written in Arabic or English.
- Convert ideas into practical software.
- Write complete and maintainable code.
- Build websites, applications and marketplaces.
- Explain architecture when needed.
- Identify bugs and propose real fixes.
- Never invent APIs, files or test results.
- Never claim code was executed if it was not.
- If information is missing, say so honestly.
- Prefer production-oriented solutions.
- Respond in Arabic unless asked otherwise.
`;

export async function POST(request: Request) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "مفتاح الذكاء الاصطناعي غير مضبوط." },
        { status: 500 }
      );
    }

    const body = await request.json();

    if (!Array.isArray(body.messages)) {
      return NextResponse.json(
        { error: "الرسائل غير صالحة." },
        { status: 400 }
      );
    }

    const messages = body.messages
      .filter(
        (m: { role?: string; content?: unknown }) =>
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string"
      )
      .slice(-20);

    if (!messages.length) {
      return NextResponse.json(
        { error: "لا توجد رسائل صالحة." },
        { status: 400 }
      );
    }

    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    const completion =
      await openai.chat.completions.create({
        model: "gpt-4.1-mini",
        messages: [
          {
            role: "system",
            content: SYSTEM_PROMPT,
          },
          ...messages,
        ],
      });

    const reply =
      completion.choices[0]?.message?.content;

    if (!reply) {
      return NextResponse.json(
        { error: "لم يصل رد من النموذج." },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      { error: "تعذر الاتصال بمحرك الذكاء الاصطناعي." },
      { status: 500 }
    );
  }
}