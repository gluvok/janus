import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { fetch } from "void/client";
import {
  DialogActionFooter,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/forms";
import { FullNameField, UsernameField } from "@/components/forms/user-fields";
import { DetailsTimestamps } from "@/components/record-details";
import { toast } from "@/components/ui/toast";
import { createUpdateMeSchema, type UpdateMeInput } from "@/schemas/users";
import { type SessionUser, userStore } from "@/stores/use-user-store";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";
import { AccountPasswordFields } from "./account-password-fields";
import { buildUpdateMePayload } from "./build-update-payload";

/** Mounted after the fresh session profile loads, so every opening starts from latest values. */
export function AccountForm({
  user,
  onSaved,
  onClose,
}: {
  /** The signed-in user from the fresh session response, with the account's ISO timestamps. */
  user: SessionUser & { created_at: string; updated_at: string };
  onSaved?: () => void;
  onClose: () => void;
}) {
  const userOptions = useUpdateFilterOptions("users");
  // Accounts made outside the app may have no username yet; the server compares with "" too.
  const currentUsername = user.username ?? "";

  const form = useForm({
    resolver: zodResolver(createUpdateMeSchema(currentUsername)),
    defaultValues: {
      name: user.name,
      username: currentUsername,
      currentPassword: "",
      password: "",
    },
  });
  const { handleSubmit, setError } = form;

  const onSubmit = async (values: UpdateMeInput) => {
    const body = buildUpdateMePayload(values, currentUsername);

    let updatedUser: SessionUser;
    try {
      // Not a query or mutation: a 401 or 403 here is a wrong current password, shown in the
      // form, not the expired session the query layer sends to login. The session survives.
      ({ data: updatedUser } = await fetch("/api/users/me", { method: "PATCH", body, retry: 0 }));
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
    <div className="flex flex-1 flex-col gap-4 pt-1 pb-0">
      <DetailsTimestamps
        createdAt={user.created_at}
        updatedAt={user.updated_at}
        createdLabel="Member since"
      />

      <FormProvider {...form}>
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-1 flex-col gap-4">
          <FormRequiredNotice />
          <FormRootError />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FullNameField placeholder="e.g. Alex Morgan" description="Your display name." />
            <UsernameField placeholder="e.g. admin1" description="Lowercase handle." />
          </div>

          <AccountPasswordFields currentUsername={currentUsername} />

          <DialogActionFooter onCancel={onClose} submitLabel="Save Changes" className="mt-auto" />
        </form>
      </FormProvider>
    </div>
  );
}
