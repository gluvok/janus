import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SentIcon } from "@hugeicons/core-free-icons";
import { Dialog, DialogContent, DialogDescription, DialogHeader } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  CharacterCount,
  FormField,
  FormRequiredNotice,
  FormRootError,
  setFormServerError,
} from "@/components/forms";
import { DialogSubmitFooter } from "@/components/dialogs/dialog-submit-footer";
import { IconDialogTitle } from "@/components/dialogs/icon-dialog-title";
import { appIcons } from "@/lib/icons";
import { fetch } from "void/client";
import {
  createSupportRequestSchema,
  SUPPORT_MESSAGE_MAX_LENGTH,
  type CreateSupportRequestInput,
} from "@/schemas/support";

interface SupportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Sends a message to the Janus team. */
export function SupportDialog({ open, onOpenChange }: SupportDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg pb-3">
        <SupportForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted with the dialog, so every opening starts with an empty message. */
function SupportForm({ onClose }: { onClose: () => void }) {
  const {
    control,
    handleSubmit,
    setError,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(createSupportRequestSchema),
    defaultValues: { message: "" },
  });

  const onSubmit = async (values: CreateSupportRequestInput) => {
    try {
      await fetch("/api/support", { method: "POST", body: values, retry: 0 });
      toast.add({
        type: "success",
        title: "Request sent",
        description: "Our team will review your message.",
      });
      onClose();
    } catch (err: unknown) {
      toast.add({
        type: "error",
        title: "Couldn't send your request",
        description: setFormServerError(setError, err, "Failed to send your request."),
      });
    }
  };

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <DialogHeader>
        <IconDialogTitle icon={appIcons.support}>Contact Support</IconDialogTitle>
        <DialogDescription>
          Describe the problem. Include any entry or weighment numbers involved so we can look into
          it quickly.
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

      <DialogSubmitFooter
        onCancel={onClose}
        isSubmitting={isSubmitting}
        submitLabel="Send Request"
        submitIcon={SentIcon}
      />
    </form>
  );
}
