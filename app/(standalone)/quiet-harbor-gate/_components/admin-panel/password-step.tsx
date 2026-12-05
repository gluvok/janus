"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SquareUnlock02Icon } from "@hugeicons/core-free-icons";
import { FormField, FormRootError, setFormServerError } from "@/components/forms";
import { PasswordInput } from "@/components/ui/password-input";
import { toast } from "@/components/ui/toast";
import { ADMIN_PANEL_PATH } from "@/lib/auth/admin-panel-path";
import { http } from "@/lib/http";
import { adminPasswordSchema } from "@/lib/schemas/onboarding";
import { SubmitButton } from "@/components/forms";

export function PasswordStep({ onUnlock }: { onUnlock: (password: string) => void }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(adminPasswordSchema),
    defaultValues: { password: "" },
  });

  const onSubmit = async ({ password }: { password: string }) => {
    try {
      await http.post(`/api${ADMIN_PANEL_PATH}/verify`, null, {
        headers: { "x-admin-password": password },
      });
      onUnlock(password);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Access denied",
        description: setFormServerError(setError, err, "Wrong password."),
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRootError control={control} />
      <FormField control={control} name="password" label="Password">
        {(field) => (
          <PasswordInput
            {...field}
            placeholder="••••••••"
            autoComplete="off"
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- the password is the only field on this page
            autoFocus
            className="h-8 text-xs"
          />
        )}
      </FormField>
      <SubmitButton isSubmitting={isSubmitting} icon={SquareUnlock02Icon} label="Continue" />
    </form>
  );
}
