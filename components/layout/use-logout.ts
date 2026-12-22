import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { http } from "@/lib/http";
import { getErrorMessage } from "@/lib/utils";
import { setSession } from "@/stores/session";

export function useLogout() {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);

    const toastId = toast.add({
      title: "Signing You Out...",
      type: "loading",
    });

    try {
      await http.post("/api/auth/logout");
      setSession(null);

      // A full page load, so no hidden <Activity> page, query cache or form draft of this
      // user survives into the next session.
      window.location.assign("/login");
    } catch (err: unknown) {
      // Still signed in: going to /login would only bounce back here without a word.
      if (toastId) toast.close(toastId);
      toast.add({
        type: "error",
        title: "Couldn't Sign You Out",
        description: getErrorMessage(err, "Please try again."),
      });
      setIsLoggingOut(false);
    }
  };

  return { isLoggingOut, handleLogout };
}
