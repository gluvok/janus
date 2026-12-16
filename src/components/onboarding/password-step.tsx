import { zodResolver } from "@hookform/resolvers/zod";
import { SquareUnlock02Icon } from "@hugeicons/core-free-icons";
import { useForm } from "react-hook-form";
import { fetch } from "void/client";

import { FormField, FormRootError, SubmitButton, setFormServerError } from "@/components/forms";
import { PasswordInput } from "@/components/ui/password-input";
import { toast } from "@/components/ui/toast";
import { adminPasswordSchema } from "@/schemas/onboarding";

import { ADMIN_PANEL_PATH } from "./admin-panel-path";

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
      // The password travels only in the header: no body, so it never sits in a JSON payload.
      await fetch(`/api${ADMIN_PANEL_PATH}/verify`, {
        method: "POST",
        headers: { "x-admin-password": password },
        retry: 0,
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
