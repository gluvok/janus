"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { RoleBadge } from "@/components/badges/role-badge";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, RefreshIcon, UserCircleIcon } from "@hugeicons/core-free-icons";
import { getErrorMessage } from "@/lib/utils";
import { AccountForm } from "./account-form";
import { useMyProfile } from "./use-my-profile";

/**
 * The loading and error states take the loaded form's height at each width, so the dialog keeps
 * its size when the profile arrives. Opening "Change password" may still grow it.
 */
const BODY_CLASS = "flex min-h-[415px] flex-col sm:min-h-[317px]";

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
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
          <div className="flex min-h-5 items-center justify-between gap-2">
            <DialogDescription>Personal profile and account credentials.</DialogDescription>
            {freshUser && <RoleBadge role={freshUser.role} />}
          </div>
        </DialogHeader>
        <div className={BODY_CLASS}>
          {isLoading ? (
            <div className="flex flex-1 items-center justify-center">
              <Spinner className="size-6 text-primary" />
            </div>
          ) : profile.isError || !freshUser ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
