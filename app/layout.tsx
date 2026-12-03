import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Manrope } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Toaster } from "@/components/ui/toast";
import { BootSplash } from "@/components/app-shell/boot-splash";
import { BootingScreen } from "@/components/app-shell/booting-screen";
import { QueryProvider } from "@/components/app-shell/query-provider";
import { getServerSession } from "@/lib/auth";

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
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png" },
      { url: "/favicon.ico", sizes: "32x32" },
    ],
    apple: "/logo.png",
  },
};

/** Reads the request's session, so it streams in behind the static document shell. */
async function SessionShell({ children }: { children: React.ReactNode }) {
  const [cookieStore, session] = await Promise.all([cookies(), getServerSession()]);

  return (
    <BootingScreen
      initialUser={session?.user ?? null}
      initialFactory={session?.factory ?? null}
      defaultOpen={cookieStore.get("sidebar_state")?.value !== "false"}
    >
      {children}
    </BootingScreen>
  );
}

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
          <Suspense fallback={<BootSplash />}>
            <SessionShell>{children}</SessionShell>
          </Suspense>
        </QueryProvider>
        <Toaster />
      </body>
    </html>
  );
}
