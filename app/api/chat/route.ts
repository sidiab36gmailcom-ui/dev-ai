import express from "express";
import { GoogleGenAI } from "@google/genai";

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

if (!GEMINI_API_KEY) {
  console.error("ERROR: GEMINI_API_KEY is missing in Render Environment Variables.");
}

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// فحص صحة الخدمة لـ Render
app.get("/", (req, res) => {
  res.status(200).json({ ok: true, service: "chat-api" });
});

// مسار الدردشة الرئيسي (متوافق مع استدعاءات /api/chat)
app.post("/api/chat", async (req, res) => {
  try {
    const body = req.body || {};
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const prompt = typeof body.prompt === "string" ? body.prompt : "";

    if (!GEMINI_API_KEY) {
      return res.status(500).json({
        error: "GEMINI_API_KEY غير مضبوط في إعدادات البيئة على Render.",
      });
    }

    // تحويل مصفوفة الرسائل إن وُجدت، أو استخدام prompt المباشر
    const contents =
      messages.length > 0
        ? messages.map((msg) => ({
            role: msg.role === "assistant" ? "model" : "user",
            parts: [{ text: String(msg.content ?? "") }],
          }))
        : prompt;

    if (!contents || (Array.isArray(contents) && contents.length === 0)) {
      return res.status(400).json({ error: "لم يتم إرسال أي رسائل أو نص." });
    }

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
    });

    return res.status(200).json({
      reply: response.text ?? "",
      text: response.text ?? "",
    });
  } catch (error) {
    console.error("Gemini API error:", error);
    return res.status(500).json({
      error: "فشل الاتصال بواجهة Gemini.",
      details: error?.message || "Unknown error",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});