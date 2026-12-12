import "@/styles.css";

import { Toaster } from "@/components/ui/toast";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Toaster>
      <main className="min-h-svh bg-background">{children}</main>
    </Toaster>
  );
}
