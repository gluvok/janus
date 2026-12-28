"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SentIcon } from "@hugeicons/core-free-icons";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  DescriptionWithCount,
  FormField,
  FormRequiredNotice,
  FormRootError,
  reportFormServerError,
} from "@/components/forms";
import { DialogSubmitFooter } from "@/components/dialogs/dialog-submit-footer";
import { useReportDirty } from "@/components/dialogs/form-dialog-root";
import { FormDialogShell } from "@/components/dialogs/form-dialog-shell";
import { http } from "@/lib/http";
import { appIcons } from "@/lib/icons";
import {
  createSupportRequestSchema,
  SUPPORT_MESSAGE_MAX_LENGTH,
  type CreateSupportRequestInput,
} from "@/lib/schemas/support";

interface SupportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Sends a message to the Mesto team. */
export function SupportDialog({ open, onOpenChange }: SupportDialogProps) {
  return (
    <FormDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title="Contact Support"
      icon={appIcons.support}
      className="sm:max-w-lg pb-3"
      description="Describe the problem. Include any entry or weighment numbers so support can look into it quickly."
    >
      <SupportForm onClose={() => onOpenChange(false)} />
    </FormDialogShell>
  );
}

/** Mounted with the dialog, so every opening starts with an empty message. */
function SupportForm({ onClose }: { onClose: () => void }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(createSupportRequestSchema),
    defaultValues: { message: "" },
  });

  useReportDirty(isDirty);

  const onSubmit = async (values: CreateSupportRequestInput) => {
    try {
      await http.post("/api/support", values);
      toast.add({
        type: "success",
        title: "Request Sent",
        description: "The Mesto support team will review your message.",
      });
      onClose();
    } catch (err: unknown) {
      reportFormServerError(setError, err, {
        title: "Couldn’t Send Request",
        fallback: "Couldn’t send your request. Try again in a moment.",
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <FormRootError control={control} />
      <FormRequiredNotice />

      <FormField
        control={control}
        name="message"
        label="Message"
        description={
          <DescriptionWithCount
            hint={
              <span className="pointer-coarse:hidden">
                Enter to send, Shift+Enter for a new line.
              </span>
            }
            control={control}
            name="message"
            max={SUPPORT_MESSAGE_MAX_LENGTH}
          />
        }
      >
        {(field) => (
          <Textarea
            {...field}
            rows={6}
            // Not disabled: that would drop the focus, which a failed send needs back.
            readOnly={isSubmitting}
            placeholder="e.g. Weighment #37 shows the wrong tare weight…"
            onKeyDown={(event) => {
              // Enter sends; Shift+Enter adds a line. Ignore Enter while an IME is composing,
              // and a held key, which would otherwise send the message again and again. A touch
              // keyboard has no Shift+Enter, so there Enter adds the line.
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.repeat &&
                !event.nativeEvent.isComposing &&
                !window.matchMedia("(pointer: coarse)").matches
              ) {
                event.preventDefault();
                if (!isSubmitting) void handleSubmit(onSubmit)();
              }
            }}
            className="text-xs"
          />
        )}
      </FormField>

      <DialogSubmitFooter
        onCancel={onClose}
        isSubmitting={isSubmitting}
        submitLabel="Send Request"
        busyLabel="Sending…"
        submitIcon={SentIcon}
      />
    </form>
  );
}
