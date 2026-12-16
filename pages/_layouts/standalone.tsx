import "@/styles.css";

import { QueryProvider } from "@/components/app-shell/query-provider";
import { Toaster } from "@/components/ui/toast";

/** Pages that stand alone, without the app shell: login and the onboarding panel. */
export default function StandaloneLayout({ children }: { children: React.ReactNode }) {
  return (
    <Toaster>
      <QueryProvider>
        <main className="size-full">{children}</main>
      </QueryProvider>
    </Toaster>
  );
}
