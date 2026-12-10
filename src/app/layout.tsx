import type { Metadata } from "next";
import { Geist_Mono, Noto_Sans_KR } from "next/font/google";
import { CaseProvider } from "@/components/case-provider";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-sans",
  weight: ["400", "500", "700", "900"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Dueprint · 임금체불 상담 도우미",
  description: "못 받은 임금을 계산하고 증거를 정리해 노동청 진정서 초안까지 만들어 드려요.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="bg-background flex min-h-full flex-col text-foreground">
        <CaseProvider>{children}</CaseProvider>
      </body>
    </html>
  );
}
