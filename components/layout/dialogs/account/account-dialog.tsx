"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { UserCircleIcon } from "@hugeicons/core-free-icons";
import type { User } from "@/lib/schemas/users";
import { AccountForm } from "./account-form";

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The signed-in user, from the user store. */
  user: User;
  onSaved?: () => void;
}

export function AccountDialog({ open, onOpenChange, user, onSaved }: AccountDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <IconDialogTitle icon={UserCircleIcon}>Account Settings</IconDialogTitle>
          <DialogDescription>Personal profile and account credentials.</DialogDescription>
        </DialogHeader>
        <AccountForm user={user} onSaved={onSaved} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
