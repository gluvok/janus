"use client";

import { DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { FormDialogRoot } from "@/components/dialogs/form-dialog-root";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { RoleBadge } from "@/components/badges/role-badge";
import { UserCircleIcon } from "@hugeicons/core-free-icons";
import { ProfileDialogBody } from "../profile-dialog-body";
import { useMyProfile } from "../use-my-profile";
import { AccountForm } from "./account-form";

/**
 * The loaded form's height, one column on phones and two from sm, so loading and errors match it.
 * Shorter viewports scroll.
 */
const BODY_CLASS =
  "flex min-h-[27rem] max-h-[calc(100dvh-10rem)] flex-col overflow-y-auto overscroll-contain sm:min-h-[21rem]";

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AccountDialog({ open, onOpenChange }: AccountDialogProps) {
  const profile = useMyProfile("account", open);

  return (
    <FormDialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <IconDialogTitle icon={UserCircleIcon}>Account Settings</IconDialogTitle>
          <div className="flex min-h-5 items-center justify-between gap-2">
            <DialogDescription>Your profile and password.</DialogDescription>
            {profile.data ? <RoleBadge role={profile.data.user.role} /> : null}
          </div>
        </DialogHeader>
        <ProfileDialogBody
          className={BODY_CLASS}
          profile={profile}
          errorFallback="Couldn’t load your profile. Try again in a moment."
        >
          {(data) => <AccountForm user={data.user} onClose={() => onOpenChange(false)} />}
        </ProfileDialogBody>
      </DialogContent>
    </FormDialogRoot>
  );
}
