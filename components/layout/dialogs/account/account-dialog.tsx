"use client";

import { useQuery } from "@tanstack/react-query";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";
import {
  DialogActionFooter,
  DialogIconBadge,
  FormErrorBanner,
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/form-primitives";
import { FullNameField, UsernameField, PasswordField } from "@/components/forms/user-fields";
import { RoleBadge } from "@/components/badges/role-badge";
import { DetailsTimestamps } from "@/components/record-details";
import { toast } from "@/components/ui/toast";
import { cn, getErrorMessage } from "@/lib/utils";
import { Key01Icon, UserCircleIcon } from "@hugeicons/core-free-icons";
import { createUpdateMeSchema, type UpdateMeInput, type User } from "@/lib/schemas/users";
import { type Factory } from "@/lib/schemas/factory";
import { userStore } from "@/stores/use-user-store";
import { factoryStore } from "@/stores/use-factory-store";
import { useUpdateFilterOptions } from "@/hooks/use-filter-options";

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
          <div className="flex items-center gap-2.5">
            <DialogIconBadge icon={UserCircleIcon} />
            <DialogTitle>Account Settings</DialogTitle>
          </div>
          <DialogDescription>Personal profile and account credentials.</DialogDescription>
        </DialogHeader>
        <AccountForm user={user} onSaved={onSaved} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted with the dialog: each opening re-reads the profile and starts from it. */
function AccountForm({
  user,
  onSaved,
  onClose,
}: Pick<AccountDialogProps, "user" | "onSaved"> & { onClose: () => void }) {
  const userOptions = useUpdateFilterOptions("users");

  const profile = useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => {
      const res = await http.get<{ data: { user: User; factory: Factory } }>("/api/users/me", {
        signal,
      });
      // The stores are what the rest of the app (and this form, through `user`) reads.
      userStore.getState().setUser(res.data.data.user);
      factoryStore.getState().setFactory(res.data.data.factory);
      return res.data.data;
    },
    // Always the latest profile: nothing else reads this query.
    gcTime: 0,
  });

  const form = useForm({
    resolver: zodResolver(createUpdateMeSchema(user.username)),
    // Follows the profile: the form restarts from it once the fresh copy arrives.
    values: { name: user.name, username: user.username, currentPassword: "", password: "" },
  });
  const { control, handleSubmit, setError } = form;

  const onSubmit = async (values: UpdateMeInput) => {
    // The schema has already trimmed both passwords; an empty one is left out.
    const isCredentialChange = values.username !== user.username || Boolean(values.password);

    const payload: UpdateMeInput = {
      name: values.name,
      username: values.username,
      ...(isCredentialChange && values.currentPassword
        ? { currentPassword: values.currentPassword }
        : {}),
      ...(values.password ? { password: values.password } : {}),
    };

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
    <div className="relative">
      {profile.isFetching && (
        <div className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-background/60 backdrop-blur-sm">
          <Spinner className="size-6 text-primary" />
        </div>
      )}

      <div
        className={cn(
          "flex flex-col gap-4 pt-1 pb-0 transition-opacity",
          profile.isFetching ? "pointer-events-none opacity-40 select-none" : "opacity-100",
        )}
      >
        <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 text-xs">
          <div className="flex items-center justify-between min-h-5">
            <span className="text-muted-foreground">Assigned role</span>
            <RoleBadge role={user.role} />
          </div>
        </div>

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

            <PasswordField
              required={false}
              placeholder="Leave blank to keep current"
              description="Needs your current password below."
            />

            <FormField
              control={control}
              name="currentPassword"
              label="Current Password (Optional)"
              icon={Key01Icon}
              required={false}
              description="Only needed when changing your username or password."
            >
              {(field) => (
                <PasswordInput
                  {...field}
                  value={field.value ?? ""}
                  placeholder="Enter current password to confirm"
                  className="h-8 text-xs"
                  autoComplete="current-password"
                />
              )}
            </FormField>

            <DialogActionFooter onCancel={onClose} submitLabel="Save Changes" />
          </form>
        </FormProvider>
      </div>
    </div>
  );
}
