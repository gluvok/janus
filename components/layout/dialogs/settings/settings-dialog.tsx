"use client";

import { Factory01Icon } from "@hugeicons/core-free-icons";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { ProfileDialogBody } from "../profile-dialog-body";
import { useMyProfile } from "../use-my-profile";
import { SettingsForm } from "./settings-form";

/**
 * The body keeps one height from loading to loaded, for admins and view-only users alike, so the
 * dialog never resizes. It is the tallest loaded state (the admin form with its API key row and footer) at each
 * width, plus the 8px of the inset that keeps focus rings unclipped. Longer content, such as a
 * save error, scrolls inside it.
 */
const BODY_CLASS =
  "-m-1 flex h-[692px] flex-col overflow-y-auto overscroll-contain p-1 sm:h-[481px]";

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
        errorFallback="Failed to load factory settings."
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
