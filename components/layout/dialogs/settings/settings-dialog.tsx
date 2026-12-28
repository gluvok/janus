"use client";

import { Factory01Icon } from "@hugeicons/core-free-icons";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { ProfileDialogBody } from "../profile-dialog-body";
import { useMyProfile } from "../use-my-profile";
import { SettingsForm } from "./settings-form";

/**
 * Min-height keeps loading and loaded states steady while allowing shorter viewports to scroll
 * inside the dialog without clipping focus rings.
 */
const BODY_CLASS =
  "-m-1 flex min-h-[24rem] max-h-[calc(100dvh-10rem)] flex-col overflow-y-auto overscroll-contain p-1 sm:min-h-[28rem]";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const profile = useMyProfile("settings", open);

  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Factory Settings"
      icon={Factory01Icon}
      className="sm:max-w-lg pb-3"
      description="Facility identity and receipt layout."
    >
      <ProfileDialogBody
        className={BODY_CLASS}
        profile={profile}
        errorFallback="Couldn’t load factory settings. Try again in a moment."
      >
        {(data) => (
          <SettingsForm
            factory={data.factory}
            userRole={data.user.role}
            onClose={() => onOpenChange(false)}
          />
        )}
      </ProfileDialogBody>
    </FormDialogShell>
  );
}
