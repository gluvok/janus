"use client";

import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import {
  DialogActionFooter,
  FormErrorBanner,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/forms";
import { FullNameField, UsernameField } from "@/components/forms/user-fields";
import { DetailsTimestamps } from "@/components/record-details";
import { toast } from "@/components/ui/toast";
import { getErrorMessage } from "@/lib/utils";
import { createUpdateMeSchema, type UpdateMeInput, type User } from "@/lib/schemas/users";
import { userStore } from "@/stores/use-user-store";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";
import { AccountPasswordFields } from "./account-password-fields";
import { buildUpdateMePayload } from "./build-update-payload";
import { useMyProfile } from "./use-my-profile";

/**
 * Mounted with the dialog. It opens at once on the saved profile, as Factory Settings does, and
 * quietly re-reads it in the background to pick up changes made elsewhere.
 */
export function AccountForm({
  user,
  onSaved,
  onClose,
}: {
  /** The signed-in user, from the user store. */
  user: User;
  onSaved?: () => void;
  onClose: () => void;
}) {
  const userOptions = useUpdateFilterOptions("users");

  const profile = useMyProfile();

  const form = useForm({
    resolver: zodResolver(createUpdateMeSchema(user.username)),
    // Follows the profile: the form restarts from it once the fresh copy arrives, keeping
    // anything already typed, since the form is usable while that copy is on its way.
    values: { name: user.name, username: user.username, currentPassword: "", password: "" },
    resetOptions: { keepDirtyValues: true },
  });
  const { handleSubmit, setError } = form;

  const onSubmit = async (values: UpdateMeInput) => {
    const payload = buildUpdateMePayload(values, user.username);

    let updatedUser: User;
    try {
      const res = await http.patch<{ data: User }>("/api/users/me", payload);
      updatedUser = res.data.data;
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Update failed",
        description: setFormServerError(setError, err, "Failed to update profile."),
      });
      return;
    }

    userOptions.upsert(updatedUser);
    userStore.getState().setUser(updatedUser);
    onSaved?.();
    toast.add({
      type: "success",
      title: "Profile updated",
      description: "Your profile details have been saved successfully.",
    });
    onClose();
  };

  return (
    <div className="flex flex-col gap-4 pt-1 pb-0">
      <DetailsTimestamps
        createdAt={user.created_at}
        updatedAt={user.updated_at}
        createdLabel="Member since"
      />

      <FormProvider {...form}>
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <FormRequiredNotice />
          <FormErrorBanner
            error={
              profile.isError
                ? getErrorMessage(profile.error, "Failed to load latest profile.")
                : null
            }
          />
          <FormRootError />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FullNameField placeholder="e.g. Alex Morgan" description="Your display name." />
            <UsernameField placeholder="e.g. admin1" description="Lowercase handle." />
          </div>

          <AccountPasswordFields currentUsername={user.username} />

          <DialogActionFooter onCancel={onClose} submitLabel="Save Changes" />
        </form>
      </FormProvider>
    </div>
  );
}
