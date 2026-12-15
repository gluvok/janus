import "@/styles.css";

import { Toaster } from "@/components/ui/toast";

/** Pages that stand alone, without the app shell: login and the onboarding panel. */
export default function StandaloneLayout({ children }: { children: React.ReactNode }) {
  return (
    <Toaster>
      <main className="size-full">{children}</main>
    </Toaster>
  );
}
