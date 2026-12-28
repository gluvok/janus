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
import {
  DEFAULT_SALARY,
  SALARY_REVALIDATE_TARGETS,
  SalaryFields,
  SalarySummary,
} from "./salary-fields";

type HikeValues = Omit<HikeLetter, "salary"> & { salary: SalaryFormValues };

const EMPTY_HIKE: HikeValues = {
  ...EMPTY_EMPLOYEE,
  new_designation: "",
  effective_date: "",
  current_ctc: Number.NaN,
  note: "",
  salary: DEFAULT_SALARY,
};

const HIKE_REVALIDATE_TARGETS = {
  ...SALARY_REVALIDATE_TARGETS,
  current_ctc: ["salary.ctc"],
} as const;

export function HikeForm({ letterhead, header }: { letterhead: Letterhead; header?: ReactNode }) {
  return (
    <LetterForm<HikeValues, HikeLetter>
      schema={hikeLetterSchema}
      defaultValues={EMPTY_HIKE}
      submitLabel="Download Hike Letter"
      revalidateTargets={HIKE_REVALIDATE_TARGETS}
      header={header}
      summary={<SalarySummary />}
      onDownload={async (letter) => {
        const { downloadHikeLetter } = await import("./pdf/download-letters");
        await downloadHikeLetter(letterhead, letter);
      }}
    >
      <FormSection title="Employee">
        <EmployeeFields />
      </FormSection>
      <FormSection title="Change">
        <div className="grid items-start gap-2.5 sm:grid-cols-3">
          <TextField<HikeValues> name="effective_date" label="Effective From" type="date" />
          <NumberField<HikeValues>
            name="current_ctc"
            label="Current Yearly CTC (₹)"
            placeholder="e.g. 500000…"
          />
          <TextField<HikeValues>
            name="new_designation"
            label="New Job Title"
            required={false}
            placeholder="e.g. Senior Supervisor…"
            description="Only if it changes."
          />
        </div>
        <MultilineField<HikeValues>
          name="note"
          label="Note"
          required={false}
          rows={2}
          placeholder="A line of thanks, or the reason for the raise…"
        />
      </FormSection>
      <SalaryFields title="New Salary" ctcLabel="New Yearly CTC (₹)" />
    </LetterForm>
  );
}
