"use client";

import * as React from "react";
import axios from "axios";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { HugeiconsIcon } from "@hugeicons/react";
import { SentIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { FormErrorBanner, FormRequiredNotice } from "@/components/form-primitives";
import { appIcons } from "@/lib/icons";
import { getErrorMessage } from "@/lib/utils";
import {
  createSupportRequestSchema,
  SUPPORT_MESSAGE_MAX_LENGTH,
  type CreateSupportRequestInput,
} from "./types";

const INITIAL_VALUES: CreateSupportRequestInput = { message: "" };

export function SupportForm() {
  const [serverError, setServerError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CreateSupportRequestInput>({
    resolver: zodResolver(createSupportRequestSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: INITIAL_VALUES,
  });

  const messageLength = watch("message").length;

  const onSubmit = async (values: CreateSupportRequestInput) => {
    setServerError(null);
    try {
      await axios.post("/api/support", values);
      toast.add({
        type: "success",
        title: "Request submitted",
        description: "Our team will review your message.",
      });
      reset(INITIAL_VALUES);
    } catch (err: unknown) {
      const message = getErrorMessage(err, "Failed to submit support request.");
      setServerError(message);
      toast.add({ type: "error", title: "Submission failed", description: message });
    }
  };

  return (
    <div className="flex flex-1 items-start justify-center p-4">
      <Card className="w-full max-w-xl">
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HugeiconsIcon icon={appIcons.support} className="size-4 text-primary" />
              Contact Support
            </CardTitle>
            <CardDescription>
              Describe the problem. Include any entry or weighment IDs involved so we can look into
              it quickly.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-col gap-3">
            <FormErrorBanner error={serverError} />
            <FormRequiredNotice />
            <Field data-invalid={Boolean(errors.message)}>
              <FieldLabel htmlFor="support-message">
                <span>Message</span>
                <span className="text-destructive font-semibold" aria-hidden="true">
                  *
                </span>
              </FieldLabel>
              <Textarea
                id="support-message"
                rows={6}
                placeholder="e.g. Weighment #37 shows the wrong tare weight."
                {...register("message")}
                onKeyDown={(event) => {
                  // Enter sends; Shift+Enter adds a line. Ignore Enter while an IME is composing.
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void handleSubmit(onSubmit)();
                  }
                }}
                aria-invalid={Boolean(errors.message)}
                className="text-xs"
              />
              {errors.message?.message && (
                <FieldError errors={[{ message: errors.message.message }]} />
              )}
              <FieldDescription className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <span>Enter to send, Shift+Enter for a new line.</span>
                <span className="font-mono tabular-nums">
                  {messageLength}/{SUPPORT_MESSAGE_MAX_LENGTH}
                </span>
              </FieldDescription>
            </Field>
          </CardContent>

          <CardFooter className="justify-end">
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <HugeiconsIcon icon={SentIcon} data-icon="inline-start" />
              )}
              Submit Request
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
