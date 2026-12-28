import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meta AI",
  description: "Chat interface",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body className="bg-[#0b141a] text-[#e9edef] antialiased overflow-hidden">
        {children}
      </body>
    </html>
  );
}