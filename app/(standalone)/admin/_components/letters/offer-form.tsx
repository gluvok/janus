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
import {
  DEFAULT_SALARY,
  SALARY_REVALIDATE_TARGETS,
  SalaryFields,
  SalarySummary,
} from "./salary-fields";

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

const OFFER_REVALIDATE_TARGETS = {
  ...SALARY_REVALIDATE_TARGETS,
  joining_date: ["accept_by"],
} as const;

export function OfferForm({ letterhead, header }: { letterhead: Letterhead; header?: ReactNode }) {
  return (
    <LetterForm<OfferValues, OfferLetter>
      schema={offerLetterSchema}
      defaultValues={EMPTY_OFFER}
      submitLabel="Download Offer Letter"
      revalidateTargets={OFFER_REVALIDATE_TARGETS}
      header={header}
      summary={<SalarySummary />}
      onDownload={async (letter) => {
        const { downloadOfferLetter } = await import("./pdf/download-letters");
        await downloadOfferLetter(letterhead, letter);
      }}
    >
      <FormSection title="Candidate">
        <div className="grid items-start gap-2.5 @xl:grid-cols-2">
          <TextField<OfferValues>
            name="candidate_name"
            label="Name"
            placeholder="e.g. Aarav Nair…"
          />
          <MultilineField<OfferValues>
            name="candidate_address"
            label="Address"
            required={false}
            rows={2}
            placeholder="Street, city, PIN code…"
          />
        </div>
      </FormSection>
      <FormSection title="Role">
        <div className="grid items-start gap-2.5 sm:grid-cols-2 @xl:grid-cols-3">
          <TextField<OfferValues>
            name="designation"
            label="Job Title"
            placeholder="e.g. Site Supervisor…"
          />
          <TextField<OfferValues>
            name="department"
            label="Department"
            required={false}
            placeholder="e.g. Operations…"
          />
          <TextField<OfferValues>
            name="work_location"
            label="Work Location"
            placeholder="e.g. Pune Plant…"
          />
          <TextField<OfferValues> name="joining_date" label="Joining Date" type="date" />
          <NumberField<OfferValues>
            name="probation_months"
            label="Probation (Months)"
            description="Enter 0 for none."
          />
          <NumberField<OfferValues>
            name="notice_days"
            label="Notice Period (Days)"
            description="The same for both sides."
          />
          <TextField<OfferValues> name="accept_by" label="Accept By" type="date" />
          <MultilineField<OfferValues>
            name="other_terms"
            label="Other Terms"
            required={false}
            rows={2}
            placeholder="Working hours, leave, joining bonus…"
            className="sm:col-span-2"
          />
        </div>
      </FormSection>
      <SalaryFields title="Salary" ctcLabel="Yearly CTC (₹)" />
    </LetterForm>
  );
}
