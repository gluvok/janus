"use client";

import { useEffect } from "react";
import { Login01Icon } from "@hugeicons/core-free-icons";
import {
  FormField,
  FormRequiredNotice,
  FormRootError,
  reportFormServerError,
  SubmitButton,
} from "@/components/forms";
import { useRouter } from "next/navigation";
import { useQueryState } from "nuqs";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { sanitizeRedirectPath } from "@/lib/redirect";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { toast } from "@/components/ui/toast";
import { loginSchema, type LoginInput } from "@/lib/schemas/users";
import { hasOtherUsersPages, setSession, type ClientSession } from "@/stores/session";
import { StandaloneCard } from "@/app/(standalone)/_components/standalone-card";

export function LoginForm() {
  const router = useRouter();
  const [next] = useQueryState("next");
  const nextUrl = sanitizeRedirectPath(next);

  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: { isSubmitting, isSubmitSuccessful },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });
  // Stays busy after a successful sign-in, until the next page has replaced this one.
  const isBusy = isSubmitting || isSubmitSuccessful;

  // Next keeps this page mounted but hidden after sign-in: without the reset, the form would come
  // back busy and with the old password when the session expires.
  useEffect(() => () => reset(), [reset]);

  const onSubmit = async (values: LoginInput) => {
    try {
      const res = await http.post<{ data: ClientSession }>("/api/auth/login", values);
      const { user } = res.data.data;

      // Next keeps the pages an expired session left mounted, so the same user finds their work
      // again. Anyone else gets a full page load, which clears them, as logging out does.
      if (hasOtherUsersPages(user)) {
        window.location.assign(nextUrl);
        return;
      }

      toast.add({
        type: "success",
        title: `Welcome Back, ${user.name}!`,
        description: "You’re signed in.",
      });

      setSession(res.data.data);
      router.push(nextUrl);
      // Layouts persist across navigation: re-render the server components (the root layout’s
      // session) for the signed-in user. Router actions run in order, so this refreshes nextUrl.
      router.refresh();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Couldn’t Log In",
        fallback: "Invalid username or password. Check your details and try again.",
      });
    }
  };

  return (
    <StandaloneCard
      title="Log In to Your Account"
      description="Enter your username and password to access the platform."
    >
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormRootError control={control} />
        <FormRequiredNotice />
        <FieldGroup>
          <FormField control={control} name="username" label="Username">
            {(field) => (
              <Input
                {...field}
                placeholder="e.g. alex_operator…"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
                className="h-8 text-xs font-mono"
              />
            )}
          </FormField>

          <FormField control={control} name="password" label="Password">
            {(field) => (
              <PasswordInput
                {...field}
                placeholder="••••••••"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="current-password"
                className="h-8 text-xs"
              />
            )}
          </FormField>
        </FieldGroup>

        <SubmitButton
          isSubmitting={isBusy}
          icon={Login01Icon}
          label="Log In"
          busyLabel="Logging In…"
        />
      </form>
    </StandaloneCard>
  );
}
