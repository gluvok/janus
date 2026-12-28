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
      submitLabel="Download experience letter"
      header={header}
      onDownload={async (letter) => {
        const { downloadExperienceLetter } = await import("./pdf/download-letters");
        await downloadExperienceLetter(letterhead, letter);
      }}
    >
      {(control) => (
        <>
          <FormSection title="Employee">
            <EmployeeFields control={control} />
          </FormSection>
          <FormSection title="Service">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <TextField control={control} name="joining_date" label="Joining date" type="date" />
              <TextField
                control={control}
                name="last_working_day"
                label="Last working day"
                type="date"
              />
            </div>
            <MultilineField
              control={control}
              name="duties"
              label="Main duties"
              required={false}
              rows={2}
              placeholder="One on each line"
            />
            <CheckboxField
              control={control}
              name="includes_conduct"
              label="Say that their conduct was good"
            />
          </FormSection>
        </>
      )}
    </LetterForm>
  );
}
