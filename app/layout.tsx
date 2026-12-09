import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "나라장터 입찰공고",
  description: "조건에 맞는 나라장터 입찰공고를 조회합니다.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
