"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { HugeiconsIcon } from "@hugeicons/react";
import { Download01Icon, Factory01Icon, SquareUnlock02Icon } from "@hugeicons/core-free-icons";
import { FormRequiredNotice } from "@/components/form-primitives";
import { RequiredFieldLabel } from "@/components/required-field-label";
import { ADMIN_PANEL_PATH } from "@/lib/admin-panel-path";
import { http } from "@/lib/http";
import { cn, getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import {
  MAX_CENTERS_PER_FACTORY,
  adminCredentials,
  createFactorySchema,
  type CreateFactoryInput,
  type CreatedFactory,
} from "@/app/quiet-harbor-gate/types";

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function downloadApiKeys({ factory, admin, centers }: CreatedFactory): void {
  const rows = [
    ["name", "value"],
    ["Factory", factory.name],
    ["Admin username", admin.username],
    ["Admin password", admin.password],
    ["Factory API key", factory.api_key],
    ...centers.map((center) => [center.name, center.api_key]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${admin.username.replace(/_admin$/, "")}_api_keys.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function PasswordStep({ onUnlock }: { onUnlock: (password: string) => void }) {
  const [password, setPassword] = useState("");
  const [isChecking, setIsChecking] = useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsChecking(true);
    try {
      await http.post(`/api${ADMIN_PANEL_PATH}/verify`, null, {
        headers: { "x-admin-password": password },
      });
      onUnlock(password);
    } catch (err: unknown) {
      setIsChecking(false);
      toast.add({
        type: "error",
        title: "Access denied",
        description: getErrorMessage(err, "Wrong password."),
      });
    }
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <Field>
        <RequiredFieldLabel htmlFor="admin-password">Password</RequiredFieldLabel>
        <PasswordInput
          id="admin-password"
          placeholder="••••••••"
          autoComplete="off"
          autoFocus
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-8 text-xs"
        />
      </Field>
      <Button
        type="submit"
        disabled={!password || isChecking}
        className="w-full h-8 text-xs font-medium cursor-pointer"
      >
        {isChecking ? (
          <Spinner className="size-3.5" />
        ) : (
          <>
            <HugeiconsIcon
              icon={SquareUnlock02Icon}
              className="size-3.5"
              data-icon="inline-start"
            />
            <span>Continue</span>
          </>
        )}
      </Button>
    </form>
  );
}

function CreateFactoryStep({
  password,
  onCreated,
}: {
  password: string;
  onCreated: (created: CreatedFactory) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateFactoryInput>({
    resolver: zodResolver(createFactorySchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: { name: "", centers: 1 },
  });

  const onSubmit = async (values: CreateFactoryInput) => {
    try {
      const res = await http.post(`/api${ADMIN_PANEL_PATH}/factories`, values, {
        headers: { "x-admin-password": password },
      });
      toast.add({ type: "success", title: "Factory created", description: res.data.message });
      onCreated(res.data.data);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Could not create factory",
        description: getErrorMessage(err, "Something went wrong."),
      });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRequiredNotice />
      <FieldGroup className="grid grid-cols-5 gap-3">
        <Field data-invalid={Boolean(errors.name)} className="col-span-3">
          <RequiredFieldLabel htmlFor="admin-factory-name">Factory name</RequiredFieldLabel>
          <Input
            id="admin-factory-name"
            placeholder="e.g. Acme Sugar"
            autoComplete="off"
            {...register("name")}
            aria-invalid={Boolean(errors.name)}
            className="h-8 text-xs"
          />
          {errors.name?.message && <FieldError errors={[{ message: errors.name.message }]} />}
        </Field>

        <Field data-invalid={Boolean(errors.centers)} className="col-span-2">
          <RequiredFieldLabel htmlFor="admin-centers">Centers</RequiredFieldLabel>
          <Input
            id="admin-centers"
            type="number"
            min={1}
            max={MAX_CENTERS_PER_FACTORY}
            step={1}
            {...register("centers", { valueAsNumber: true })}
            aria-invalid={Boolean(errors.centers)}
            className="h-8 text-xs"
          />
          {errors.centers?.message && <FieldError errors={[{ message: errors.centers.message }]} />}
        </Field>
      </FieldGroup>

      <Button
        type="submit"
        disabled={isSubmitting}
        className="w-full h-8 text-xs font-medium cursor-pointer"
      >
        {isSubmitting ? (
          <Spinner className="size-3.5" />
        ) : (
          <>
            <HugeiconsIcon icon={Factory01Icon} className="size-3.5" data-icon="inline-start" />
            <span>Create factory</span>
          </>
        )}
      </Button>
    </form>
  );
}

function CreatedStep({ created, onReset }: { created: CreatedFactory; onReset: () => void }) {
  return (
    <div className="flex flex-col gap-4 text-xs">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Admin username</dt>
        <dd className="font-mono break-all">{created.admin.username}</dd>
        <dt className="text-muted-foreground">Admin password</dt>
        <dd className="font-mono break-all">{created.admin.password}</dd>
      </dl>

      <div className="flex flex-col gap-1">
        <span className="text-muted-foreground">
          {created.centers.length} {created.centers.length === 1 ? "center" : "centers"}
        </span>
        <ul className="max-h-40 overflow-y-auto rounded-md border border-border/75 px-2.5 py-1.5">
          {created.centers.map((center) => (
            <li key={center.name}>{center.name}</li>
          ))}
        </ul>
      </div>

      <p className="text-muted-foreground">
        The API keys can&apos;t be shown again after you leave this page. Download them now.
      </p>

      <Button
        type="button"
        onClick={() => downloadApiKeys(created)}
        className="w-full h-8 text-xs font-medium cursor-pointer"
      >
        <HugeiconsIcon icon={Download01Icon} className="size-3.5" data-icon="inline-start" />
        <span>Download API keys</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={onReset}
        className="w-full h-8 text-xs font-medium cursor-pointer"
      >
        Create another factory
      </Button>
    </div>
  );
}

export function AdminPanel({ className, ...props }: React.ComponentProps<"div">) {
  // The password lives only in this component, so reloading the page asks for it again.
  const [password, setPassword] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedFactory | null>(null);

  let title = "Admin";
  let description = "Enter the admin password to continue.";
  if (created) {
    title = created.factory.name;
    description = `Factory created. Its admin signs in as ${adminCredentials(created.factory.name).username}.`;
  } else if (password) {
    title = "New factory";
    description = "Creates the factory, its admin user and its centers.";
  }

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="border border-border/75 bg-card/95 shadow-xs rounded-xl">
        <CardHeader className="flex flex-col gap-1.5">
          <CardTitle className="text-lg font-bold tracking-tight">{title}</CardTitle>
          <CardDescription className="text-xs text-muted-foreground">{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {password === null ? (
            <PasswordStep onUnlock={setPassword} />
          ) : created ? (
            <CreatedStep created={created} onReset={() => setCreated(null)} />
          ) : (
            <CreateFactoryStep password={password} onCreated={setCreated} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
