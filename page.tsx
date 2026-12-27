"use client";

import { useState } from "react";

export default function Home() {
  const [message, setMessage] = useState("");

  return (
    <main style={{
      minHeight: "100vh",
      background: "#0b0f19",
      color: "white",
      padding: "40px 20px",
      fontFamily: "Arial",
      direction: "rtl"
    }}>
      <h1 style={{ textAlign: "center", fontSize: 36 }}>
        DEV AI
      </h1>

      <p style={{ textAlign: "center", color: "#aaa" }}>
        مساعدك الذكي لتطوير البرمجيات
      </p>

      <div style={{
        maxWidth: 700,
        margin: "60px auto",
        display: "flex",
        gap: 10
      }}>
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="اكتب فكرة مشروعك هنا..."
          style={{
            flex: 1,
            padding: 16,
            borderRadius: 10,
            border: "1px solid #444",
            background: "#171e2d",
            color: "white"
          }}
        />

        <button
          onClick={() => alert("مرحباً بك في DEV AI")}
          style={{
            padding: "12px 24px",
            borderRadius: 10,
            background: "#2563eb",
            color: "white",
            border: 0
          }}
        >
          إرسال
        </button>
      </div>
    </main>
  );
}
