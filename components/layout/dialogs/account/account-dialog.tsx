"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { RoleBadge } from "@/components/badges/role-badge";
import { UserCircleIcon } from "@hugeicons/core-free-icons";
import { ProfileDialogBody } from "../profile-dialog-body";
import { useMyProfile } from "../use-my-profile";
import { AccountForm } from "./account-form";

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

  return (
    // A stray tap beside the dialog must not throw away what was typed.
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <IconDialogTitle icon={UserCircleIcon}>Account Settings</IconDialogTitle>
          <div className="flex min-h-5 items-center justify-between gap-2">
            <DialogDescription>Personal profile and account credentials.</DialogDescription>
            {profile.data && <RoleBadge role={profile.data.user.role} />}
          </div>
        </DialogHeader>
        <ProfileDialogBody
          className={BODY_CLASS}
          profile={profile}
          errorFallback="Failed to load profile."
        >
          {(data) => (
            <AccountForm user={data.user} onSaved={onSaved} onClose={() => onOpenChange(false)} />
          )}
        </ProfileDialogBody>
      </DialogContent>
    </Dialog>
  );
}
