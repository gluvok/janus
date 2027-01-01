"use client";

import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import { DialogActionFooter, FormNotice, reportFormServerError } from "@/components/forms";
import { FullNameField, UsernameField } from "@/components/forms/user-fields";
import { DetailsTimestamps } from "@/components/record-details";
import { toast } from "@/components/ui/toast";
import { createUpdateMeSchema, type UpdateMeInput, type User } from "@/lib/schemas/users";
import { useUserStore } from "@/stores/use-user-store";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";
import { AccountPasswordFields } from "./account-password-fields";

/** Mounted after the fresh session profile loads, so every opening starts from latest values. */
export function AccountForm({
  user,
  onClose,
}: {
  /** The signed-in user from the fresh session response. */
  user: User;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const userOptions = useUpdateFilterOptions("users");

  const form = useForm({
    resolver: zodResolver(createUpdateMeSchema(user.username)),
    defaultValues: { name: user.name, username: user.username, currentPassword: "", password: "" },
  });
  const { handleSubmit, setError } = form;

  const onSubmit = async (values: UpdateMeInput) => {
    let updatedUser: User;
    try {
      const res = await http.patch<{ data: User }>("/api/users/me", values);
      updatedUser = res.data.data;
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Update Failed",
        fallback: "Couldn’t update your profile. Try again in a moment.",
      });
      return;
    }

    userOptions.upsert(updatedUser);
    useUserStore.getState().setUser(updatedUser);
    // The users table shows this account too, and the sidebar opens this form on any page.
    void queryClient.invalidateQueries({ queryKey: queryKeys.dataTable("users") });
    toast.add({
      type: "success",
      title: "Profile Updated",
      description: "Saved your profile details.",
    });
    onClose();
  };

  return (
    <div className="flex flex-1 flex-col gap-4 pt-1 pb-0">
      <DetailsTimestamps
        createdAt={user.created_at}
        updatedAt={user.updated_at}
        createdLabel="Member Since"
      />

      <FormProvider {...form}>
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-1 flex-col gap-4">
          <FormNotice />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FullNameField
              placeholder="e.g. Alex Morgan…"
              description="Your display name."
              autoComplete="name"
            />
            <UsernameField placeholder="e.g. admin1…" description="Lowercase handle." />
          </div>

          <AccountPasswordFields currentUsername={user.username} />

          <DialogActionFooter
            onCancel={onClose}
            submitLabel="Save Changes"
            busyLabel="Saving…"
            className="mt-auto"
          />
        </form>
      </FormProvider>
    </div>
  );
}
