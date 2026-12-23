import { format } from "date-fns";
import * as z from "zod";
import { multilineSchema } from "./multiline.ts";

const requiredText = (label: string, maxLength = 100) =>
  z
    .string()
    .trim()
    .min(1, { error: `Enter the ${label}` })
    .max(maxLength, { error: `At most ${maxLength} characters` });

const optionalText = (maxLength = 100) =>
  z
    .string()
    .trim()
    .max(maxLength, { error: `At most ${maxLength} characters` });

/** A calendar day as "yyyy-MM-dd", which is what a date input holds. */
const daySchema = z.iso
  .date({ error: "Enter a date" })
  // Typing "26" into a date input gives the year 0026.
  .refine((day) => day >= "1950-01-01", { error: "Enter the year in full" });

const today = () => format(new Date(), "yyyy-MM-dd");

/** Whole rupees; `limit` is how the maximum reads in the error. */
const rupees = (max: number, limit: string) =>
  z
    .int({ error: "Enter whole rupees" })
    .min(0, { error: "Can't be negative" })
    .max(max, { error: `At most ${limit}` });

const ctcSchema = rupees(10_00_00_000, "₹10 crore").min(1, { error: "Must be more than 0" });

const percent = z
  .number({ error: "Enter a percentage" })
  .min(0, { error: "Can't be negative" })
  .max(100, { error: "At most 100%" });

/** The issuer's details, printed on every letter. */
export const letterheadSchema = z.strictObject({
  company_name: requiredText("company's registered name"),
  office_address: requiredText("registered office address", 200),
  /** Blank for a business that isn't a registered company. */
  cin: optionalText(21),
  phone: requiredText("phone number", 30),
  email: z.email({ error: "Enter a valid email address" }).max(100),
  website: optionalText(),
  signatory_name: requiredText("signatory's name"),
  signatory_title: requiredText("signatory's job title"),
});
export type Letterhead = z.infer<typeof letterheadSchema>;

const newRegimeSalarySchema = z.object({
  regime: z.literal("new"),
  ctc: ctcSchema,
  basic_percent: percent.min(1, { error: "At least 1%" }),
});

const oldRegimeSalarySchema = newRegimeSalarySchema
  .extend({
    regime: z.literal("old"),
    /** Both are percentages of basic pay. */
    hra_percent: percent,
    leave_travel_percent: percent,
    monthly_rent: rupees(1_00_00_000, "₹1 crore"),
    /** The rented home is in a city where half of basic pay counts, not 40%. */
    is_metro_rent: z.boolean(),
    // The yearly limits of sections 123 (old 80C), 126 (old 80D) and 22.
    savings: rupees(1_50_000, "₹1,50,000"),
    health_insurance: rupees(1_00_000, "₹1,00,000"),
    home_loan_interest: rupees(2_00_000, "₹2,00,000"),
  })
  .refine(
    (salary) =>
      salary.basic_percent * (100 + salary.hra_percent + salary.leave_travel_percent) <= 10_000,
    {
      path: ["basic_percent"],
      error: "Basic pay, HRA and leave travel add up to more than the CTC",
    },
  );

/** The new regime drops the old one's fields, so a hidden one can't block a letter. */
export const salarySchema = z.discriminatedUnion("regime", [
  newRegimeSalarySchema,
  oldRegimeSalarySchema,
]);
export type Salary = z.infer<typeof salarySchema>;

/** The salary fields as the form holds them: all of them, whichever regime is picked. */
export type SalaryFormValues = Omit<z.infer<typeof oldRegimeSalarySchema>, "regime"> & {
  regime: Salary["regime"];
};

// The multi-line limits below are the longest that fit their page with every other field full.

export const offerLetterSchema = z
  .strictObject({
    candidate_name: requiredText("candidate's name"),
    candidate_address: multilineSchema("Address", 300, 5),
    designation: requiredText("job title"),
    department: optionalText(),
    work_location: requiredText("work location"),
    joining_date: daySchema,
    accept_by: daySchema,
    /** 0 for no probation. */
    probation_months: z
      .int({ error: "Enter whole months" })
      .min(0, { error: "Can't be negative" })
      .max(24, { error: "At most 24 months" }),
    notice_days: z
      .int({ error: "Enter whole days" })
      .min(1, { error: "At least 1 day" })
      .max(180, { error: "At most 180 days" }),
    other_terms: multilineSchema("Other terms", 500, 6),
    salary: salarySchema,
  })
  .refine((letter) => letter.accept_by <= letter.joining_date, {
    path: ["accept_by"],
    error: "Must be on or before the joining date",
  })
  .refine((letter) => letter.accept_by >= today(), {
    path: ["accept_by"],
    error: "Can't be in the past, as the offer lapses after it",
  });
export type OfferLetter = z.infer<typeof offerLetterSchema>;

const employeeFields = {
  employee_name: requiredText("employee's name"),
  employee_id: optionalText(50),
  designation: requiredText("job title"),
  department: optionalText(),
};

export const hikeLetterSchema = z
  .strictObject({
    ...employeeFields,
    /** Blank when the job title stays the same. */
    new_designation: optionalText(),
    effective_date: daySchema,
    current_ctc: ctcSchema,
    note: multilineSchema("Note", 400, 5),
    salary: salarySchema,
  })
  .refine((letter) => letter.salary.ctc > letter.current_ctc, {
    path: ["salary", "ctc"],
    error: "Must be more than the current CTC",
  });
export type HikeLetter = z.infer<typeof hikeLetterSchema>;

export const experienceLetterSchema = z
  .strictObject({
    ...employeeFields,
    joining_date: daySchema,
    last_working_day: daySchema,
    duties: multilineSchema("Duties", 700, 8),
    includes_conduct: z.boolean(),
  })
  .refine((letter) => letter.joining_date <= letter.last_working_day, {
    path: ["last_working_day"],
    error: "Must be on or after the joining date",
  })
  .refine((letter) => letter.last_working_day <= today(), {
    path: ["last_working_day"],
    error: "Can't be in the future, as the letter says the job has ended",
  });
export type ExperienceLetter = z.infer<typeof experienceLetterSchema>;

export const relievingLetterSchema = z
  .strictObject({
    ...employeeFields,
    resignation_date: daySchema,
    last_working_day: daySchema,
    is_handover_complete: z.boolean(),
  })
  .refine((letter) => letter.resignation_date <= letter.last_working_day, {
    path: ["last_working_day"],
    error: "Must be on or after the resignation date",
  })
  .refine((letter) => letter.resignation_date <= today(), {
    path: ["resignation_date"],
    error: "Can't be in the future, as the letter says it was accepted",
  });
export type RelievingLetter = z.infer<typeof relievingLetterSchema>;
