import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Geist, Geist_Mono, Manrope } from "next/font/google";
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

// Written by the sidebar in components/ui when it is opened or closed.
const SIDEBAR_COOKIE_NAME = "sidebar_state";

export const metadata: Metadata = {
  title: { default: "Mesto", template: "%s | Mesto" },
  description: "Mesto Automations Platform",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eceeea" },
    { media: "(prefers-color-scheme: dark)", color: "#161914" },
  ],
};

/**
 * Reads the request's session and the saved sidebar state, so they stream in behind the static
 * document shell. Both are read here because this boundary is shown once: the dashboard below
 * it then needs no loading boundary of its own.
 */
async function SessionShell({ children }: { children: React.ReactNode }) {
  const [session, cookieStore] = await Promise.all([getServerSession(), cookies()]);

  return (
    <BootingScreen
      initialSession={session}
      sidebarOpen={cookieStore.get(SIDEBAR_COOKIE_NAME)?.value !== "false"}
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
        <NuqsAdapter>
          <QueryProvider>
            <Suspense fallback={<BootSplash />}>
              <SessionShell>{children}</SessionShell>
            </Suspense>
          </QueryProvider>
        </NuqsAdapter>
        <Toaster />
      </body>
    </html>
  );
}
