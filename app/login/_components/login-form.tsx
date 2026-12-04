"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Login01Icon } from "@hugeicons/core-free-icons";
import {
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/forms";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { http } from "@/lib/http";
import { cn, sanitizeRedirectPath } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { loginSchema, type LoginInput, type User } from "@/lib/schemas/users";
import type { Factory } from "@/lib/schemas/factory";
import { userStore } from "@/stores/use-user-store";
import { factoryStore } from "@/stores/use-factory-store";

export function LoginForm({ className, ...props }: React.ComponentProps<"div">) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = sanitizeRedirectPath(searchParams.get("next"));

  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting, isSubmitSuccessful },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });
  // Stays busy after a successful sign-in, until the next page has replaced this one.
  const isBusy = isSubmitting || isSubmitSuccessful;

  const onSubmit = async (values: LoginInput) => {
    try {
      const res = await http.post<{ data: { user: User; factory: Factory } }>(
        "/api/auth/login",
        values,
      );
      const { user, factory } = res.data.data;
      userStore.getState().setUser(user);
      factoryStore.getState().setFactory(factory);

      toast.add({
        type: "success",
        title: `Good to see you, ${user.name}!`,
        description: "Signed in successfully.",
      });

      router.push(nextUrl);
      // Layouts persist across navigation: re-render the server components (the root layout's
      // session) for the signed-in user. Router actions run in order, so this refreshes nextUrl.
      router.refresh();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Login failed",
        description: setFormServerError(setError, err, "Invalid username or password."),
      });
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="border border-border/75 bg-card/95 shadow-xs rounded-xl">
        <CardHeader className="flex flex-col gap-1.5">
          <CardTitle className="text-lg font-bold tracking-tight">Login to your account</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Enter your system username and password to access the platform.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <FormRootError control={control} />
            <FormRequiredNotice />
            <FieldGroup>
              <FormField control={control} name="username" label="Username">
                {(field) => (
                  <Input
                    {...field}
                    placeholder="e.g. alex_operator"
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
                    autoComplete="current-password"
                    className="h-8 text-xs"
                  />
                )}
              </FormField>
            </FieldGroup>

            <Button
              type="submit"
              disabled={isBusy}
              className="w-full h-8 text-xs font-medium cursor-pointer"
            >
              {isBusy ? (
                <div className="flex items-center gap-1.5">
                  <Spinner className="size-3.5" />
                  <span>Logging in...</span>
                </div>
              ) : (
                <>
                  <HugeiconsIcon icon={Login01Icon} className="size-3.5" data-icon="inline-start" />
                  <span>Login</span>
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
