تفضل الكود المحدث لملف `route.ts` للتعامل مع استقبال الصور أو الملفات وإرسالها إلى نموذج Gemini (باستخدام مكتبة `@google/genai` الحديثة):

```typescript
import { GoogleGenAI } from '@google/genai';
import { NextResponse } from 'node_server'; // أو الإطار الذي تستخدمه مثل Next.js

// تهيئة الـ SDK (تأكد من وجود GEMINI_API_KEY في ملف البيئة .env)
const ai = new GoogleGenAI();

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const prompt = formData.get('prompt') as string || "صف هذه الصورة أو الملف";
    const file = formData.get('file') as File | null;

    let contents: any = [prompt];

    // إذا تم إرسال ملف/صورة مع الطلب
    if (file) {
      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);
      
      // تحويل الملف إلى تنسيق الجزء الداخلي لـ Gemini (InlineData)
      const filePart = {
        inlineData: {
          data: buffer.toString("base64"),
          mimeType: file.type,
        },
      };

      contents = [prompt, filePart];
    }

    // استدعاء نموذج Gemini (مثلاً gemini-2.5-flash للصور والنصوص)
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: contents,
    });

    return NextResponse.json({ success: true, text: response.text });

  } catch (error: any) {
    console.error("Gemini API Error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
```

**ملاحظات سريعة:**
1. يستخدم الكود `FormData` لاستقبال النصوص والملفات معاً في نفس الطلب.
2. يتم تحويل الملف إلى `Base64` وإرساله كـ `inlineData` لنموذج `gemini-2.5-flash` (وهو النموذج الموصى به للوسائط المتعددة).
3. تأكد من تثبيت الحزمة الحديثة: `npm install @google/genai`.