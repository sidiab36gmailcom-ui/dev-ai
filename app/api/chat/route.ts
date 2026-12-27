import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!Array.isArray(body.messages)) {
      return NextResponse.json(
        { error: "صيغة الرسائل غير صحيحة." },
        { status: 400 }
      );
    }

    const lastMessage = body.messages.at(-1);

    if (
      !lastMessage ||
      lastMessage.role !== "user" ||
      typeof lastMessage.content !== "string"
    ) {
      return NextResponse.json(
        { error: "الرسالة غير صالحة." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      reply:
        "تم الاتصال بخادم DEV AI بنجاح.\n\n" +
        "رسالتك: " +
        lastMessage.content +
        "\n\nهذه رسالة اختبار، ولم يتم ربط نموذج الذكاء الاصطناعي بعد.",
    });
  } catch {
    return NextResponse.json(
      { error: "تعذر معالجة الطلب." },
      { status: 500 }
    );
  }
}