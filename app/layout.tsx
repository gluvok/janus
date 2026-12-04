import type { Metadata } from "next";
import { Geist, Geist_Mono, Manrope } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/toast";
import { UnauthorizedRedirect } from "@/components/app-shell/unauthorized-redirect";
import { QueryProvider } from "@/components/app-shell/query-provider";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-heading",
  preload: true,
});

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
  preload: true,
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  preload: true,
});

export const metadata: Metadata = {
  title: { default: "Mesto", template: "%s | Mesto" },
  description: "Mesto Automations Platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={cn(
        "h-full antialiased scroll-smooth",
        geistSans.variable,
        geistMono.variable,
        manrope.variable,
      )}
      data-scroll-behavior="smooth"
    >
      <body>
        <QueryProvider>
          <UnauthorizedRedirect />
          {children}
        </QueryProvider>
        <Toaster />
      </body>
    </html>
  );
}
