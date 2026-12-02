"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, SentIcon } from "@hugeicons/core-free-icons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  CharacterCount,
  DialogIconBadge,
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/form-primitives";
import { http } from "@/lib/http";
import { appIcons } from "@/lib/icons";
import {
  createSupportRequestSchema,
  SUPPORT_MESSAGE_MAX_LENGTH,
  type CreateSupportRequestInput,
} from "@/app/support/types";

const INITIAL_VALUES: CreateSupportRequestInput = { message: "" };

export interface SupportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Sends a message to the Mesto team. */
export function SupportDialog({ open, onOpenChange }: SupportDialogProps) {
  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { isSubmitting },
  } = useForm<CreateSupportRequestInput>({
    resolver: zodResolver(createSupportRequestSchema),
    mode: "onSubmit",
    reValidateMode: "onChange",
    defaultValues: INITIAL_VALUES,
  });

  useEffect(() => {
    if (open) reset(INITIAL_VALUES);
  }, [open, reset]);

  const onSubmit = async (values: CreateSupportRequestInput) => {
    try {
      await http.post("/api/support", values);
      toast.add({
        type: "success",
        title: "Request sent",
        description: "Our team will review your message.",
      });
      onOpenChange(false);
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Couldn't send your request",
        description: setFormServerError(setError, err, "Failed to send your request."),
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg pb-3">
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <DialogHeader>
            <div className="flex items-center gap-2.5">
              <DialogIconBadge icon={appIcons.support} />
              <DialogTitle>Contact Support</DialogTitle>
            </div>
            <DialogDescription>
              Describe the problem. Include any entry or weighment numbers involved so we can look
              into it quickly.
            </DialogDescription>
          </DialogHeader>

          <FormRootError control={control} />
          <FormRequiredNotice />

          <FormField
            control={control}
            name="message"
            label="Message"
            description={
              <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <span>Enter to send, Shift+Enter for a new line.</span>
                <CharacterCount control={control} name="message" max={SUPPORT_MESSAGE_MAX_LENGTH} />
              </span>
            }
          >
            {(field) => (
              <Textarea
                {...field}
                rows={6}
                disabled={isSubmitting}
                placeholder="e.g. Weighment #37 shows the wrong tare weight."
                onKeyDown={(event) => {
                  // Enter sends; Shift+Enter adds a line. Ignore Enter while an IME is composing,
                  // and a held key, which would otherwise send the message again and again.
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.repeat &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    void handleSubmit(onSubmit)();
                  }
                }}
                className="text-xs"
              />
            )}
          </FormField>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="h-8 text-xs"
            >
              <HugeiconsIcon
                icon={Cancel01Icon}
                className="size-3.5 text-muted-foreground"
                data-icon="inline-start"
              />
              <span>Cancel</span>
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting} className="h-8 gap-1.5 text-xs">
              {isSubmitting ? (
                <Spinner className="size-3.5" data-icon="inline-start" />
              ) : (
                <HugeiconsIcon icon={SentIcon} className="size-3.5" data-icon="inline-start" />
              )}
              <span>Send Request</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
