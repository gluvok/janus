import type { ReactNode } from "react";
import {
  relievingLetterSchema,
  type Letterhead,
  type RelievingLetter,
} from "@/lib/schemas/letters";
import { CheckboxField, TextField } from "../shared/form-fields";
import { FormSection } from "../shared/form-section";
import { EMPTY_EMPLOYEE, EmployeeFields } from "./employee-fields";
import { LetterForm } from "./letter-form";

const EMPTY_RELIEVING: RelievingLetter = {
  ...EMPTY_EMPLOYEE,
  resignation_date: "",
  last_working_day: "",
  is_handover_complete: false,
};

const RELIEVING_REVALIDATE_TARGETS = {
  resignation_date: ["last_working_day"],
} as const;

export function RelievingForm({
  letterhead,
  header,
}: {
  letterhead: Letterhead;
  header?: ReactNode;
}) {
  return (
    <LetterForm<RelievingLetter, RelievingLetter>
      schema={relievingLetterSchema}
      defaultValues={EMPTY_RELIEVING}
      submitLabel="Download Relieving Letter"
      revalidateTargets={RELIEVING_REVALIDATE_TARGETS}
      header={header}
      onDownload={async (letter) => {
        const { downloadRelievingLetter } = await import("./pdf/download-letters");
        await downloadRelievingLetter(letterhead, letter);
      }}
    >
      <FormSection title="Employee">
        <EmployeeFields />
      </FormSection>
      <FormSection title="Exit">
        <p className="text-xs text-muted-foreground">
          For someone who resigned. The letter confirms the resignation was accepted.
        </p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <TextField<RelievingLetter>
            name="resignation_date"
            label="Resignation Date"
            type="date"
          />
          <TextField<RelievingLetter>
            name="last_working_day"
            label="Last Working Day"
            type="date"
          />
        </div>
        <CheckboxField<RelievingLetter>
          name="is_handover_complete"
          label="State that the handover is complete and company property is returned"
        />
      </FormSection>
    </LetterForm>
  );
}
