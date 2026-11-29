"use client";

/**
 * @file components/notification-prompt.tsx
 * @description Asks once per visit to turn on device alerts. "Allow" opens the browser's own
 * permission prompt, so the choice lands in the site settings.
 */

import * as React from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { PushState } from "@/lib/push-client";

const DISMISSED_KEY = "janus:push-prompt-dismissed"; // sessionStorage: asks again on the next visit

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
  const [open, setOpen] = React.useState(() => state === "default" && !wasDismissed());
  if (state !== "default") return null;

  const dismiss = () => {
    rememberDismissed();
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && dismiss()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BellRing className="size-4" /> Allow notifications?
          </DialogTitle>
          <DialogDescription>
            Get an alert on this device for every new entry and weighment, even when this tab is
            closed.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
