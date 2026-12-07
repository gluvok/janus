"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { RoleBadge } from "@/components/badges/role-badge";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon, UserCircleIcon } from "@hugeicons/core-free-icons";
import { getErrorMessage } from "@/lib/utils";
import type { User } from "@/lib/schemas/users";
import { AccountForm } from "./account-form";
import { useMyProfile } from "./use-my-profile";

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Optional legacy prop; the dialog always fetches and renders the fresh session user. */
  user?: User;
  onSaved?: () => void;
}

export function AccountDialog({ open, onOpenChange, onSaved }: AccountDialogProps) {
  const profile = useMyProfile(open);
  const isLoading = profile.isPending || profile.isFetching;
  const freshUser = !isLoading && !profile.isError ? profile.data?.user : undefined;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <IconDialogTitle icon={UserCircleIcon}>Account Settings</IconDialogTitle>
          <div className="flex items-center justify-between gap-2">
            <DialogDescription>Personal profile and account credentials.</DialogDescription>
            {freshUser && <RoleBadge role={freshUser.role} />}
          </div>
        </DialogHeader>
        {isLoading ? (
          <div className="flex min-h-40 items-center justify-center">
            <Spinner className="size-6 text-primary" />
          </div>
        ) : profile.isError || !freshUser ? (
          <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
            <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <HugeiconsIcon icon={AlertCircleIcon} className="size-4 shrink-0" />
              <span>{getErrorMessage(profile.error, "Failed to load profile.")}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => profile.refetch()}
              className="h-8 gap-1.5 text-xs"
            >
              <HugeiconsIcon icon={RefreshIcon} className="size-3.5" data-icon="inline-start" />
              Retry
            </Button>
          </div>
        ) : (
          <AccountForm user={freshUser} onSaved={onSaved} onClose={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}
