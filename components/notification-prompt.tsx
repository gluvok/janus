"use client";

/**
 * @file components/notification-prompt.tsx
 * @description Asks once per visit to turn on device alerts. "Allow" opens the browser's own
 * permission prompt, so the choice lands in the site settings. On iPhone Safari, where alerts
 * need the site on the Home Screen first, it shows how to add it instead.
 */

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isIosBrowser } from "@/hooks/use-install-prompt";
import { appIcons } from "@/lib/icons";
import type { PushState } from "@/lib/push-client";

const DISMISSED_KEY = "mesto_push_prompt_dismissed"; // sessionStorage: asks again on the next visit

// Safari private mode can throw on storage access; losing the "dismissed" flag only re-asks.
function wasDismissed(): boolean {
  try {
    return !!sessionStorage.getItem(DISMISSED_KEY);
  } catch {
    return false;
  }
}

function rememberDismissed() {
  try {
    sessionStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    // see wasDismissed
  }
}

export function NotificationPrompt({
  state,
  enable,
}: {
  state: PushState;
  enable: () => Promise<void>;
}) {
  const ios = state === "unsupported" && isIosBrowser();
  const asks = state === "default" || ios;
  const [open, setOpen] = React.useState(() => asks && !wasDismissed());
  if (!asks) return null;

  const dismiss = () => {
    rememberDismissed();
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && dismiss()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HugeiconsIcon icon={appIcons.notifications} className="size-4" />{" "}
            {ios ? "Add Mesto to your Home Screen" : "Allow notifications?"}
          </DialogTitle>
          <DialogDescription>
            {ios
              ? "To get alerts on this device, tap Share, then Add to Home Screen. Open Mesto from the new icon and allow alerts."
              : "Get an alert on this device for every new entry and weighment, even when this tab is closed."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {ios ? (
            <Button onClick={dismiss}>OK</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={dismiss}>
                Not now
              </Button>
              <Button
                onClick={() => {
                  setOpen(false);
                  void enable(); // straight from the click: browsers need a user gesture to prompt
                }}
              >
                Allow
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
