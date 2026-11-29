import type { Metadata } from "next";
import "./globals.css";
import { ClientProviders } from "@/components/ClientProviders";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "UnboxIQ (ReturnKavach) — Return Inspection & Claim Copilot",
  description: "Multimodal AI Return-Inspection & Marketplace Claim Copilot for Indian MSME & D2C Sellers",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ClientProviders>
          <AppShell>{children}</AppShell>
        </ClientProviders>
      </body>
    </html>
  );
}
