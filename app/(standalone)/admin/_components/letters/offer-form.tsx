import type { ReactNode } from "react";
import {
  offerLetterSchema,
  type Letterhead,
  type OfferLetter,
  type SalaryFormValues,
} from "@/lib/schemas/letters";
import { MultilineField, NumberField, TextField } from "../shared/form-fields";
import { FormSection } from "../shared/form-section";
import { LetterForm } from "./letter-form";
import { DEFAULT_SALARY, SalaryFields, SalarySummary } from "./salary-fields";

type OfferValues = Omit<OfferLetter, "salary"> & { salary: SalaryFormValues };

const EMPTY_OFFER: OfferValues = {
  candidate_name: "",
  candidate_address: "",
  designation: "",
  department: "",
  work_location: "",
  joining_date: "",
  accept_by: "",
  probation_months: 6,
  notice_days: 30,
  other_terms: "",
  salary: DEFAULT_SALARY,
};

export function OfferForm({ letterhead, header }: { letterhead: Letterhead; header?: ReactNode }) {
  return (
    <LetterForm<OfferValues, OfferLetter>
      schema={offerLetterSchema}
      defaultValues={EMPTY_OFFER}
      submitLabel="Download offer letter"
      header={header}
      summary={(control) => <SalarySummary control={control} />}
      onDownload={async (letter) => {
        const { downloadOfferLetter } = await import("./pdf/download-letters");
        await downloadOfferLetter(letterhead, letter);
      }}
    >
      {(control) => (
        <>
          <FormSection title="Candidate">
            <div className="grid items-start gap-2.5 @xl:grid-cols-2">
              <TextField control={control} name="candidate_name" label="Name" />
              <MultilineField
                control={control}
                name="candidate_address"
                label="Address"
                required={false}
                rows={2}
              />
            </div>
          </FormSection>
          <FormSection title="Role">
            <div className="grid items-start gap-2.5 sm:grid-cols-2 @xl:grid-cols-3">
              <TextField control={control} name="designation" label="Job title" />
              <TextField control={control} name="department" label="Department" required={false} />
              <TextField control={control} name="work_location" label="Work location" />
              <TextField control={control} name="joining_date" label="Joining date" type="date" />
              <NumberField
                control={control}
                name="probation_months"
                label="Probation (months)"
                description="0 for none."
              />
              <NumberField
                control={control}
                name="notice_days"
                label="Notice period (days)"
                description="The same for both sides."
              />
              <TextField control={control} name="accept_by" label="Accept by" type="date" />
              <MultilineField
                control={control}
                name="other_terms"
                label="Other terms"
                required={false}
                rows={2}
                placeholder="Working hours, leave, joining bonus"
                className="sm:col-span-2"
              />
            </div>
          </FormSection>
          <SalaryFields control={control} title="Salary" ctcLabel="Yearly CTC (₹)" />
        </>
      )}
    </LetterForm>
  );
}
