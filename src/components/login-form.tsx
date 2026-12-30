import { zodResolver } from "@hookform/resolvers/zod";
import { Login01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { Controller, useForm } from "react-hook-form";
import { fetch, FetchError } from "void/client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { loginSchema, type LoginInput } from "@/schemas/login";
import { sanitizeRedirectPath } from "@/server/guard/redirect";

const FALLBACK_ERROR = "Invalid username or password.";

function Required() {
  return (
    <span aria-hidden="true" className="text-destructive">
      *
    </span>
  );
}

function errorText(e: unknown): string {
  if (!(e instanceof FetchError)) return FALLBACK_ERROR;
  const data = e.data as { error?: unknown } | undefined;
  return typeof data?.error === "string" ? data.error : FALLBACK_ERROR;
}

export function LoginForm({ className, ...props }: React.ComponentProps<"div">) {
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });
  // Stays busy after a successful sign-in, until the next page has replaced this one.
  const pending = form.formState.isSubmitting || form.formState.isSubmitSuccessful;

  async function onSubmit({ username, password }: LoginInput) {
    try {
      // The schema trims the username only; the password is sent exactly as typed.
      await fetch("/api/login", { method: "POST", body: { username, password }, retry: 0 });
    } catch (e) {
      const message = errorText(e);
      toast.add({ type: "error", title: "Login failed", description: message });
      // A root error keeps isSubmitSuccessful false, so the button is enabled again.
      form.setError("root", { message });
      form.resetField("password");
      form.setFocus("password");
      return;
    }
    // A full load, so the guard middleware sets the signed-in shared data for the next page.
    window.location.assign(sanitizeRedirectPath(new URLSearchParams(location.search).get("next")));
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="rounded-xl border border-border/75 bg-card/95 shadow-xs">
        <CardHeader className="flex flex-col gap-1.5">
          <CardTitle className="text-lg font-bold tracking-tight">Login to your account</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">
            Enter your system username and password to access the platform.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
            <FieldGroup>
              <Controller
                name="username"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="username">
                      Username <Required />
                    </FieldLabel>
                    <Input
                      {...field}
                      id="username"
                      placeholder="e.g. alex_operator"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      className="h-8 font-mono text-xs"
                      aria-required="true"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
              <Controller
                name="password"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="password">
                      Password <Required />
                    </FieldLabel>
                    <PasswordInput
                      {...field}
                      id="password"
                      placeholder="••••••••"
                      autoComplete="current-password"
                      className="h-8 text-xs"
                      aria-required="true"
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                  </Field>
                )}
              />
              <Field>
                <Button type="submit" disabled={pending}>
                  {pending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <HugeiconsIcon icon={Login01Icon} strokeWidth={2} data-icon="inline-start" />
                  )}
                  {pending ? "Logging in..." : "Login"}
                </Button>
              </Field>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
