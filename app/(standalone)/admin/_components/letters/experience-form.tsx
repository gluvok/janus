import type { ReactNode } from "react";
import {
  experienceLetterSchema,
  type ExperienceLetter,
  type Letterhead,
} from "@/lib/schemas/letters";
import { CheckboxField, MultilineField, TextField } from "../shared/form-fields";
import { FormSection } from "../shared/form-section";
import { EMPTY_EMPLOYEE, EmployeeFields } from "./employee-fields";
import { LetterForm } from "./letter-form";

const EMPTY_EXPERIENCE: ExperienceLetter = {
  ...EMPTY_EMPLOYEE,
  joining_date: "",
  last_working_day: "",
  duties: "",
  includes_conduct: false,
};

const EXPERIENCE_REVALIDATE_TARGETS = {
  joining_date: ["last_working_day"],
} as const;

export function ExperienceForm({
  letterhead,
  header,
}: {
  letterhead: Letterhead;
  header?: ReactNode;
}) {
  return (
    <LetterForm<ExperienceLetter, ExperienceLetter>
      schema={experienceLetterSchema}
      defaultValues={EMPTY_EXPERIENCE}
      submitLabel="Download Experience Letter"
      revalidateTargets={EXPERIENCE_REVALIDATE_TARGETS}
      header={header}
      onDownload={async (letter) => {
        const { downloadExperienceLetter } = await import("./pdf/download-letters");
        await downloadExperienceLetter(letterhead, letter);
      }}
    >
      <FormSection title="Employee">
        <EmployeeFields />
      </FormSection>
      <FormSection title="Service">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <TextField<ExperienceLetter> name="joining_date" label="Joining Date" type="date" />
          <TextField<ExperienceLetter>
            name="last_working_day"
            label="Last Working Day"
            type="date"
          />
        </div>
        <MultilineField<ExperienceLetter>
          name="duties"
          label="Main Duties"
          required={false}
          rows={2}
          placeholder="One duty on each line…"
        />
        <CheckboxField<ExperienceLetter>
          name="includes_conduct"
          label="State that their conduct was good"
        />
      </FormSection>
    </LetterForm>
  );
}
