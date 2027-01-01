// @vitest-environment jsdom
import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { addDays, format } from "date-fns";
import { beforeEach, expect, test, vi } from "vitest";
import {
  LettersStep,
  type LetterKind,
} from "@/app/(standalone)/admin/_components/letters/letters-step";
import { ExperienceLetterView } from "@/app/(standalone)/admin/_components/letters/pdf/experience-letter-view";
import { HikeLetterView } from "@/app/(standalone)/admin/_components/letters/pdf/hike-letter-view";
import { OfferLetterView } from "@/app/(standalone)/admin/_components/letters/pdf/offer-letter-view";
import { RelievingLetterView } from "@/app/(standalone)/admin/_components/letters/pdf/relieving-letter-view";
import {
  experienceLetterSchema,
  hikeLetterSchema,
  offerLetterSchema,
  relievingLetterSchema,
  type Letterhead,
} from "@/lib/schemas/letters";
import { servicePeriod } from "@/lib/service-period";
import { restoreLetterhead, useLetterheadStore } from "@/stores/use-letterhead-store";

const downloads = vi.hoisted(() => ({ downloadOfferLetter: vi.fn() }));
vi.mock("@/app/(standalone)/admin/_components/letters/pdf/download-letters", () => downloads);

const letterhead: Letterhead = {
  company_name: "Example Private Limited",
  office_address: "1 Test Road, Bhubaneswar",
  cin: "",
  phone: "0674 000 0000",
  email: "hr@example.com",
  website: "",
  signatory_name: "A Signatory",
  signatory_title: "Director",
};
const day = (offset: number) => format(addDays(new Date(), offset), "yyyy-MM-dd");
const newSalary = { regime: "new" as const, ctc: 12_00_000, basic_percent: 50 };
const oldSalary = {
  ...newSalary,
  regime: "old" as const,
  hra_percent: 50,
  leave_travel_percent: 10,
  monthly_rent: 20_000,
  is_metro_rent: false,
  savings: 0,
  health_insurance: 0,
  home_loan_interest: 0,
};
const offer = {
  candidate_name: "Test Candidate",
  candidate_address: "",
  designation: "Engineer",
  department: "",
  work_location: "Bhubaneswar",
  joining_date: day(24),
  accept_by: day(14),
  probation_months: 6,
  notice_days: 30,
  other_terms: "",
  salary: newSalary,
};
const employee = {
  employee_name: "Test Employee",
  employee_id: "",
  designation: "Engineer",
  department: "",
};
const hike = {
  ...employee,
  new_designation: "",
  effective_date: "2027-01-01",
  current_ctc: 10_00_000,
  note: "",
  salary: newSalary,
};
const issue = { letterhead, number: "OL-1", issuedAt: new Date(2026, 11, 22) };

/** The input with this label in the letter on show; the other letters' forms are hidden. */
const field = (label: RegExp) => {
  const [input, ...others] = screen
    .getAllByLabelText<HTMLInputElement>(label)
    .filter((element) => !element.closest("[style*='display: none']"));
  expect(others).toEqual([]);
  return input;
};
const type = (label: RegExp, value: string) =>
  fireEvent.change(field(label), { target: { value } });

/** The letters, with the editing state the admin shell keeps for them. */
function Letters({ kind }: { kind: LetterKind }) {
  const [isEditing, setIsEditing] = useState(false);
  return (
    <LettersStep
      kind={kind}
      isEditing={isEditing}
      onEditingChange={setIsEditing}
      onViewChange={() => {}}
    />
  );
}

beforeEach(() => {
  localStorage.clear();
  downloads.downloadOfferLetter.mockReset();
  useLetterheadStore.setState({ letterhead: null });
});

test("company details are asked for once, then kept in the browser", async () => {
  render(<Letters kind="offer" />);
  expect(screen.queryByRole("button", { name: "Download Offer Letter" })).toBeNull();

  type(/^Registered Name/, letterhead.company_name);
  type(/^Registered Office Address/, letterhead.office_address);
  type(/^Phone/, letterhead.phone);
  type(/^Email/, letterhead.email);
  type(/^Name/, letterhead.signatory_name);
  type(/^Job Title/, letterhead.signatory_title);
  fireEvent.click(screen.getByRole("button", { name: "Save Company Details" }));

  expect(await screen.findByRole("button", { name: "Download Offer Letter" })).toBeTruthy();
  const saved: unknown = JSON.parse(localStorage.getItem("mesto_letterhead")!).state;
  expect(restoreLetterhead(saved)).toEqual(letterhead);
});

test("editing the company details keeps a half-filled letter", async () => {
  useLetterheadStore.setState({ letterhead });
  render(<Letters kind="offer" />);
  type(/^Yearly CTC/, "1200000");

  fireEvent.click(screen.getByRole("button", { name: "Edit Details" }));
  type(/^Registered Name/, "Renamed Private Limited");
  fireEvent.click(screen.getByRole("button", { name: "Save Company Details" }));

  expect(await screen.findByText("Renamed Private Limited")).toBeTruthy();
  expect(field(/^Yearly CTC/).value).toBe("1200000");
});

test("looking at another letter keeps this one", () => {
  useLetterheadStore.setState({ letterhead });
  const { rerender } = render(<Letters kind="offer" />);
  type(/^Yearly CTC/, "1200000");
  rerender(<Letters kind="hike" />);
  expect(field(/^New Yearly CTC/).value).toBe("");
  rerender(<Letters kind="offer" />);
  expect(field(/^Yearly CTC/).value).toBe("1200000");
});

test("fixing HRA clears the error shown under basic pay", async () => {
  useLetterheadStore.setState({ letterhead });
  render(<Letters kind="offer" />);
  type(/^Yearly CTC/, "1200000");
  fireEvent.click(screen.getByRole("button", { name: "Old Regime" }));
  type(/^HRA/, "95");
  fireEvent.click(screen.getByRole("button", { name: "Download Offer Letter" }));
  expect(await screen.findByText(/stays within 100% of CTC/)).toBeTruthy();

  type(/^HRA/, "50");
  await waitFor(() => expect(screen.queryByText(/stays within 100% of CTC/)).toBeNull());
});

test("fixing the joining date clears the error shown under the last working day", async () => {
  useLetterheadStore.setState({ letterhead });
  render(<Letters kind="experience" />);
  type(/^Joining Date/, "2026-03-01");
  type(/^Last Working Day/, "2026-02-01");
  expect(screen.queryByText(/on or after the joining date/)).toBeNull();
  type(/^Name/, employee.employee_name);
  type(/^Job Title/, employee.designation);
  fireEvent.click(screen.getByRole("button", { name: "Download Experience Letter" }));
  expect(await screen.findByText(/on or after the joining date/)).toBeTruthy();

  type(/^Joining Date/, "2026-01-01");
  await waitFor(() => expect(screen.queryByText(/on or after the joining date/)).toBeNull());
});

test("saved details that no longer fit are dropped", () => {
  expect(restoreLetterhead(undefined)).toBeNull();
  expect(restoreLetterhead({ letterhead: { company_name: "Only a name" } })).toBeNull();
});

test("a bad old-regime number doesn't block a new-regime offer", async () => {
  useLetterheadStore.setState({ letterhead });
  render(<Letters kind="offer" />);
  type(/^Name/, offer.candidate_name);
  type(/^Job Title/, offer.designation);
  type(/^Work Location/, offer.work_location);
  type(/^Joining Date/, offer.joining_date);
  type(/^Accept By/, offer.accept_by);
  type(/^Yearly CTC/, "1200000");

  fireEvent.click(screen.getByRole("button", { name: "Old Regime" }));
  type(/^HRA/, "");
  fireEvent.click(screen.getByRole("button", { name: "Download Offer Letter" }));
  expect(await screen.findByText("Enter a percentage.")).toBeTruthy();
  expect(downloads.downloadOfferLetter).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "New Regime" }));
  expect(screen.queryByLabelText(/^HRA/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Download Offer Letter" }));
  await waitFor(() =>
    expect(downloads.downloadOfferLetter).toHaveBeenCalledWith(letterhead, offer),
  );
});

test("the offer letter's breakup follows the regime", () => {
  const { container, rerender } = render(<OfferLetterView issue={issue} letter={offer} />);
  const annexure = () => {
    const pages = container.querySelectorAll<HTMLElement>(".receipt-page");
    expect(pages).toHaveLength(3);
    return within(pages[2]);
  };
  expect(annexure().queryByText("House rent allowance")).toBeNull();
  expect(annexure().getByText("₹75,000")).toBeTruthy();

  rerender(<OfferLetterView issue={issue} letter={{ ...offer, salary: oldSalary }} />);
  expect(annexure().getByText("House rent allowance")).toBeTruthy();
  expect(annexure().getByText("Less: House rent allowance exemption")).toBeTruthy();
});

test("an offer without probation doesn't mention it", () => {
  const { rerender } = render(<OfferLetterView issue={issue} letter={offer} />);
  expect(screen.getByText("Probation.")).toBeTruthy();
  rerender(<OfferLetterView issue={issue} letter={{ ...offer, probation_months: 0 }} />);
  expect(screen.queryByText("Probation.")).toBeNull();
});

test("the hike letter works out the increase", () => {
  render(<HikeLetterView issue={issue} letter={hike} />);
  expect(screen.getByText("₹2,00,000 (20%)")).toBeTruthy();
});

test("the experience and relieving letters certify only what was ticked", () => {
  const conduct = /conduct during this time was good/;
  const experience = {
    ...employee,
    joining_date: "2024-01-01",
    last_working_day: "2026-03-31",
    duties: "",
    includes_conduct: false,
  };
  const { rerender } = render(<ExperienceLetterView issue={issue} letter={experience} />);
  expect(screen.queryByText(conduct)).toBeNull();
  rerender(
    <ExperienceLetterView issue={issue} letter={{ ...experience, includes_conduct: true }} />,
  );
  expect(screen.getByText(conduct)).toBeTruthy();

  const handover = /completed the handover/;
  const relieving = {
    ...employee,
    resignation_date: "2026-02-01",
    last_working_day: "2026-03-31",
    is_handover_complete: false,
  };
  rerender(<RelievingLetterView issue={issue} letter={relieving} />);
  expect(screen.queryByText(handover)).toBeNull();
  rerender(
    <RelievingLetterView issue={issue} letter={{ ...relieving, is_handover_complete: true }} />,
  );
  expect(screen.getByText(handover)).toBeTruthy();
});

test.each([
  ["2024-01-01", "2026-03-31", "2 years and 3 months"],
  ["2025-04-01", "2026-03-31", "1 year"],
  ["2026-02-01", "2026-02-28", "1 month"],
  ["2026-03-01", "2026-03-10", "10 days"],
  ["2026-03-01", "2026-03-01", "1 day"],
])("working from %s to %s is %s", (from, to, period) => {
  expect(servicePeriod(from, to)).toBe(period);
});

const errorPaths = (result: { error?: { issues: Array<{ path: PropertyKey[] }> } }) =>
  result.error?.issues.map(({ path }) => path.join("."));

test("dates and pay must be in order", () => {
  expect(errorPaths(offerLetterSchema.safeParse(offer))).toBeUndefined();
  expect(errorPaths(offerLetterSchema.safeParse({ ...offer, accept_by: day(25) }))).toEqual([
    "accept_by",
  ]);
  expect(errorPaths(hikeLetterSchema.safeParse({ ...hike, current_ctc: 12_00_000 }))).toEqual([
    "salary.ctc",
  ]);
  const relieving = {
    ...employee,
    resignation_date: "2026-12-01",
    last_working_day: "2026-11-30",
    is_handover_complete: false,
  };
  expect(errorPaths(relievingLetterSchema.safeParse(relieving))).toEqual(["last_working_day"]);

  expect(errorPaths(offerLetterSchema.safeParse({ ...offer, accept_by: day(-1) }))).toEqual([
    "accept_by",
  ]);
  const notYetResigned = { ...relieving, resignation_date: day(1), last_working_day: day(30) };
  expect(errorPaths(relievingLetterSchema.safeParse(notYetResigned))).toEqual(["resignation_date"]);
  const shortYear = { ...relieving, resignation_date: "0026-11-01" };
  expect(errorPaths(relievingLetterSchema.safeParse(shortYear))).toEqual(["resignation_date"]);

  const tooMuch = { ...oldSalary, hra_percent: 95 };
  expect(errorPaths(offerLetterSchema.safeParse({ ...offer, salary: tooMuch }))).toEqual([
    "salary.basic_percent",
  ]);
});

test("an experience letter needs a job that has ended", () => {
  const experience = (last_working_day: string) =>
    experienceLetterSchema.safeParse({
      ...employee,
      joining_date: "2024-01-01",
      last_working_day,
      duties: "",
      includes_conduct: false,
    }).success;
  expect(experience(day(0))).toBe(true);
  expect(experience(day(1))).toBe(false);
  expect(experience("2023-12-31")).toBe(false);
});
