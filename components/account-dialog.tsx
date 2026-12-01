"use client";

import { useEffect, useState } from "react";
import { http } from "@/lib/http";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/form-primitives";
import { FullNameField, UsernameField, PasswordField } from "@/components/user-fields";
import { RoleBadge } from "@/components/role-badge";
import { toast } from "@/components/ui/toast";
import { cn, formatDateTime } from "@/lib/utils";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar01Icon, Clock01Icon, Key01Icon, UserCircleIcon } from "@hugeicons/core-free-icons";
import { createUpdateMeSchema, type UpdateMeInput, type User } from "@/app/users/types";
import { type Factory } from "@/app/settings/types";
import { useUserStore } from "@/stores/use-user-store";
import { useFactoryStore } from "@/stores/use-factory-store";
import { useFilterOptionsStore } from "@/stores/use-filter-options-store";

interface AccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User;
  onUserUpdated: (user: User) => void;
}

function getInitialAccountValues(user: User): UpdateMeInput {
  return {
    name: user.name,
    username: user.username,
    currentPassword: "",
    password: "",
  };
}

export function AccountDialog({ open, onOpenChange, user, onUserUpdated }: AccountDialogProps) {
  const [currentUser, setCurrentUser] = useState<User>(user);
  const [isFetchingProfile, setIsFetchingProfile] = useState(false);

  const form = useForm<UpdateMeInput>({
    resolver: zodResolver(createUpdateMeSchema(currentUser.username)),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: getInitialAccountValues(currentUser),
  });
  const { control, handleSubmit, reset, setError } = form;

  useEffect(() => {
    if (!open) return;
    setIsFetchingProfile(true);
    http
      .get<{ data: { user: User; factory: Factory } }>("/api/users/me")
      .then((res) => {
        const { user: freshUser, factory: freshFactory } = res.data.data;
        setCurrentUser(freshUser);
        reset(getInitialAccountValues(freshUser));
        useUserStore.getState().setUser(freshUser);
        useFactoryStore.getState().setFactory(freshFactory);
      })
      .catch((err: unknown) => {
        setFormServerError(setError, err, "Failed to load latest profile.");
      })
      .finally(() => {
        setIsFetchingProfile(false);
      });
  }, [open, reset, setError]);

  const onSubmit = async (values: UpdateMeInput) => {
    const trimmedPassword = values.password?.trim();
    const trimmedCurrentPassword = values.currentPassword?.trim();
    const isCredentialChange = values.username !== currentUser.username || Boolean(trimmedPassword);

    const payload: UpdateMeInput = {
      name: values.name,
      username: values.username,
      ...(isCredentialChange && trimmedCurrentPassword
        ? { currentPassword: trimmedCurrentPassword }
        : {}),
      ...(trimmedPassword ? { password: trimmedPassword } : {}),
    };

    try {
      const res = await http.patch<{ data: User }>("/api/users/me", payload);
      useFilterOptionsStore.getState().invalidateUsers();
      const updatedUser = res.data.data;

      setCurrentUser(updatedUser);
      onUserUpdated(updatedUser);
      useUserStore.getState().setUser(updatedUser);

      toast.add({
        type: "success",
        title: "Profile updated",
        description: "Your profile details have been saved successfully.",
      });

      onOpenChange(false);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Update failed",
        description: setFormServerError(setError, err, "Failed to update profile."),
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md pb-3">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogIconBadge icon={UserCircleIcon} />
            <DialogTitle>Account Settings</DialogTitle>
          </div>
          <DialogDescription>Personal profile and account credentials.</DialogDescription>
        </DialogHeader>

        <div className="relative">
          {isFetchingProfile && (
            <div className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-background/60 backdrop-blur-sm">
              <Spinner className="size-6 text-primary" />
            </div>
          )}

          <div
            className={cn(
              "flex flex-col gap-4 pt-1 pb-0 transition-opacity",
              isFetchingProfile ? "pointer-events-none opacity-40 select-none" : "opacity-100",
            )}
          >
            <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 text-xs">
              <div className="flex items-center justify-between min-h-5">
                <span className="text-muted-foreground">Assigned Role</span>
                <RoleBadge role={currentUser.role} />
              </div>
              <div className="flex items-center justify-between min-h-5">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <HugeiconsIcon icon={Calendar01Icon} className="size-3" />
                  <span>Member Since</span>
                </span>
                <span className="text-foreground">{formatDateTime(currentUser.created_at)}</span>
              </div>
              <div className="flex items-center justify-between min-h-5">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <HugeiconsIcon icon={Clock01Icon} className="size-3" />
                  <span>Last Updated</span>
                </span>
                <span className="text-foreground">{formatDateTime(currentUser.updated_at)}</span>
              </div>
            </div>

            <FormProvider {...form}>
              <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
                <FormRequiredNotice />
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

                <DialogActionFooter
                  onCancel={() => onOpenChange(false)}
                  submitLabel="Save Changes"
                />
              </form>
            </FormProvider>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
