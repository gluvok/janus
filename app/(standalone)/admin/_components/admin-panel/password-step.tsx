"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SquareUnlock02Icon } from "@hugeicons/core-free-icons";
import { FormField, FormRootError, reportFormServerError, SubmitButton } from "@/components/forms";
import { PasswordInput } from "@/components/ui/password-input";
import { adminPasswordSchema } from "@/lib/schemas/onboarding";
import { adminPost } from "./admin-api";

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
      await adminPost("/verify", null, password);
      onUnlock(password);
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Access Denied",
        fallback: "Wrong password. Check it and try again.",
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
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            onFocus={() => void import("./admin-shell")}
            className="h-8 text-xs"
          />
        )}
      </FormField>
      <SubmitButton
        isSubmitting={isSubmitting}
        icon={SquareUnlock02Icon}
        label="Unlock Panel"
        busyLabel="Unlocking…"
      />
    </form>
  );
}
