import type { Metadata } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";

const arabicFont = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
});

export const metadata: Metadata = {
  title: "DEV AI",
  description: "مساعدك الذكي لهندسة البرمجيات",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl" className="dark">
      <body
        className={`${arabicFont.variable} font-sans bg-[#0b141a] text-[#e9edef] antialiased overflow-hidden`}
        style={{ backgroundColor: "#0b141a", color: "#e9edef", margin: 0 }}
      >
        {children}
      </body>
    </html>
  );
}