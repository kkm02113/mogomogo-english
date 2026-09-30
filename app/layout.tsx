import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "모고모고 | 고2 영어 시험지 만들기",
  description: "영어 지문에서 시험지까지. 선생님이 검토하고 완성하는 고2 영어 문제 제작 공간.",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
