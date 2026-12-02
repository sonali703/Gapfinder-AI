import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GapFinder AI — Intelligent Knowledge Gap Diagnostics",
  description:
    "AI-powered RAG learning platform that exposes blind spots, misconceptions, and surface-level recall directly from your study materials.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen antialiased bg-[#060918] text-slate-100 selection:bg-indigo-500/40 selection:text-white">
        {children}
      </body>
    </html>
  );
}
