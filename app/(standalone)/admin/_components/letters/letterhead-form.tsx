import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FloppyDiskIcon } from "@hugeicons/core-free-icons";
import { FormRequiredNotice, SubmitButton } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { letterheadSchema, type Letterhead } from "@/lib/schemas/letters";
import { FormActions } from "../shared/form-actions";
import { TextField } from "../shared/form-fields";
import { FormSection } from "../shared/form-section";
import { useReportUnsaved } from "../shared/unsaved-forms";

const EMPTY_LETTERHEAD: Letterhead = {
  company_name: "",
  office_address: "",
  cin: "",
  phone: "",
  email: "",
  website: "",
  signatory_name: "",
  signatory_title: "",
};

export function LetterheadForm({
  letterhead,
  onSave,
  onCancel,
}: {
  letterhead: Letterhead | null;
  onSave: (letterhead: Letterhead) => void;
  /** Omitted when there are no saved details to go back to. */
  onCancel?: () => void;
}) {
  const {
    control,
    handleSubmit,
    formState: { isDirty },
  } = useForm<Letterhead>({
    resolver: zodResolver(letterheadSchema),
    defaultValues: letterhead ?? EMPTY_LETTERHEAD,
  });
  const clearUnsaved = useReportUnsaved(isDirty);

  const save = (values: Letterhead) => {
    clearUnsaved();
    onSave(values);
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit(save)}
      className="@container w-full rounded-xl border border-border/80 bg-card"
    >
      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-heading text-sm font-semibold tracking-tight text-foreground">
            Company details
          </h2>
          <p className="text-xs text-muted-foreground">
            They print on every letter and are saved in this browser only.
          </p>
        </div>
        <FormRequiredNotice />
        <FormSection title="Company">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <TextField
              control={control}
              name="company_name"
              label="Registered name"
              placeholder="As on the registration certificate"
            />
            <TextField control={control} name="office_address" label="Registered office address" />
            <TextField control={control} name="phone" label="Phone" type="tel" />
            <TextField control={control} name="email" label="Email" type="email" />
            <TextField
              control={control}
              name="cin"
              label="CIN"
              required={false}
              spellCheck={false}
              description="A registered company must print it."
            />
            <TextField
              control={control}
              name="website"
              label="Website"
              type="url"
              required={false}
            />
          </div>
        </FormSection>
        <FormSection title="Signatory">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <TextField control={control} name="signatory_name" label="Name" />
            <TextField
              control={control}
              name="signatory_title"
              label="Job title"
              placeholder="e.g. Director"
            />
          </div>
        </FormSection>
      </div>
      <FormActions>
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              clearUnsaved();
              onCancel();
            }}
            className="h-8 px-3 text-xs font-medium cursor-pointer"
          >
            Cancel
          </Button>
        )}
        <SubmitButton
          isSubmitting={false}
          icon={FloppyDiskIcon}
          label="Save company details"
          className="sm:w-auto sm:px-3.5"
        />
      </FormActions>
    </form>
  );
}
