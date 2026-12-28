import type { ReactNode } from "react";
import {
  hikeLetterSchema,
  type HikeLetter,
  type Letterhead,
  type SalaryFormValues,
} from "@/lib/schemas/letters";
import { MultilineField, NumberField, TextField } from "../shared/form-fields";
import { FormSection } from "../shared/form-section";
import { EMPTY_EMPLOYEE, EmployeeFields } from "./employee-fields";
import { LetterForm } from "./letter-form";
import { DEFAULT_SALARY, SalaryFields, SalarySummary } from "./salary-fields";

type HikeValues = Omit<HikeLetter, "salary"> & { salary: SalaryFormValues };

const EMPTY_HIKE: HikeValues = {
  ...EMPTY_EMPLOYEE,
  new_designation: "",
  effective_date: "",
  current_ctc: Number.NaN,
  note: "",
  salary: DEFAULT_SALARY,
};

export function HikeForm({ letterhead, header }: { letterhead: Letterhead; header?: ReactNode }) {
  return (
    <LetterForm<HikeValues, HikeLetter>
      schema={hikeLetterSchema}
      defaultValues={EMPTY_HIKE}
      submitLabel="Download hike letter"
      header={header}
      summary={(control) => <SalarySummary control={control} />}
      onDownload={async (letter) => {
        const { downloadHikeLetter } = await import("./pdf/download-letters");
        await downloadHikeLetter(letterhead, letter);
      }}
    >
      {(control) => (
        <>
          <FormSection title="Employee">
            <EmployeeFields control={control} />
          </FormSection>
          <FormSection title="Change">
            <div className="grid items-start gap-2.5 sm:grid-cols-3">
              <TextField
                control={control}
                name="effective_date"
                label="Effective from"
                type="date"
              />
              <NumberField
                control={control}
                name="current_ctc"
                label="Current yearly CTC (₹)"
                placeholder="e.g. 500000"
              />
              <TextField
                control={control}
                name="new_designation"
                label="New job title"
                required={false}
                description="Only if it changes."
              />
            </div>
            <MultilineField
              control={control}
              name="note"
              label="Note"
              required={false}
              rows={2}
              placeholder="A line of thanks, or the reason for the raise"
            />
          </FormSection>
          <SalaryFields control={control} title="New salary" ctcLabel="New yearly CTC (₹)" />
        </>
      )}
    </LetterForm>
  );
}
