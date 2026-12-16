// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GuidebookDialog } from "@/components/guidebook/guidebook-dialog";
import { SECTIONS } from "@/components/guidebook/sections";
import { SupportDialog } from "@/components/layout/dialogs/support-dialog";
import { Toaster } from "@/components/ui/toast";
import { RBAC_MATRIX } from "@/lib/rbac";
import { SUPPORT_MESSAGE_MAX_LENGTH } from "@/schemas/support";

const { fetchMock, FakeFetchError } = vi.hoisted(() => {
  class FakeFetchError extends Error {
    status: number;
    data: unknown;
    constructor(status: number, data: unknown) {
      super(`HTTP ${status}`);
      this.status = status;
      this.data = data;
    }
  }
  return { fetchMock: vi.fn(), FakeFetchError };
});

vi.mock("void/client", () => ({ fetch: fetchMock, FetchError: FakeFetchError }));

beforeEach(() => {
  fetchMock.mockReset();
  // jsdom has no scrollIntoView; the guidebook nav calls it on each topic button.
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(cleanup);

function renderSupport() {
  const onOpenChange = vi.fn();
  render(
    <Toaster>
      <SupportDialog open onOpenChange={onOpenChange} />
    </Toaster>,
  );
  return onOpenChange;
}

const type = (message: string) =>
  fireEvent.change(screen.getByLabelText(/Message/), { target: { value: message } });
const send = () => fireEvent.click(screen.getByRole("button", { name: /Send Request/ }));

describe("SupportDialog", () => {
  it("shows the character count against the limit", () => {
    renderSupport();
    expect(screen.getByText(`0/${SUPPORT_MESSAGE_MAX_LENGTH}`)).toBeTruthy();

    type("Weighment 37 is wrong");

    expect(screen.getByText(`21/${SUPPORT_MESSAGE_MAX_LENGTH}`)).toBeTruthy();
  });

  it("posts the message, toasts success and closes", async () => {
    fetchMock.mockResolvedValue({ data: { id: 1 }, message: "Support request submitted." });
    const onOpenChange = renderSupport();

    type("Weighment 37 is wrong");
    send();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/support", {
      method: "POST",
      body: { message: "Weighment 37 is wrong" },
      retry: 0,
    });
    expect(await screen.findByText("Request sent")).toBeTruthy();
  });

  it("does not post an empty message or one over the limit", async () => {
    renderSupport();

    send();
    expect(await screen.findByText("Please describe your issue.")).toBeTruthy();

    type("x".repeat(SUPPORT_MESSAGE_MAX_LENGTH + 1));
    send();
    expect(
      await screen.findByText(`Message must not exceed ${SUPPORT_MESSAGE_MAX_LENGTH} characters.`),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [429, "Too many requests. Try again in 59 minutes."],
    [400, "Message must not exceed 2000 characters."],
  ])("shows the server text for a %s and stays open", async (status, error) => {
    fetchMock.mockRejectedValue(new FakeFetchError(status, { error }));
    const onOpenChange = renderSupport();

    type("Help");
    send();

    // Once as the banner in the form and once as the toast.
    await waitFor(() => expect(screen.getAllByText(error)).toHaveLength(2));
    expect(screen.getByText("Couldn't send your request")).toBeTruthy();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("GuidebookDialog", () => {
  it("lists every section title and opens each topic", () => {
    render(<GuidebookDialog open onOpenChange={vi.fn()} />);
    const nav = screen.getByRole("navigation", { name: "Guidebook topics" });

    expect(SECTIONS).toHaveLength(8);
    for (const section of SECTIONS) {
      fireEvent.click(within(nav).getByRole("button", { name: section.title }));
      expect(screen.getByRole("heading", { name: section.title })).toBeTruthy();
    }
  });

  it("describes the Void rules for plate edits and equal weights", () => {
    render(<GuidebookDialog open onOpenChange={vi.fn()} />);
    const nav = screen.getByRole("navigation", { name: "Guidebook topics" });

    fireEvent.click(within(nav).getByRole("button", { name: "Correcting a plate" }));
    expect(screen.getByText(/changelog holds a plate correction/)).toBeTruthy();
    expect(screen.getByText(/equal weights, the new weighment is void/)).toBeTruthy();
  });

  it("keeps the Mesto name, void-by-equal-weights rule and photo wording", () => {
    render(<GuidebookDialog open onOpenChange={vi.fn()} />);
    const nav = screen.getByRole("navigation", { name: "Guidebook topics" });

    expect(screen.getByText(/^How to use Mesto/).textContent).toContain("Mesto");
    fireEvent.click(within(nav).getByRole("button", { name: "Voiding a record" }));
    expect(
      screen.getByText(/also makes a void weighment and voids both of its entries/),
    ).toBeTruthy();
    fireEvent.click(within(nav).getByRole("button", { name: "Adding manual records" }));
    expect(screen.getByText(/Mesto stores and serves photos itself/)).toBeTruthy();
  });

  it("builds the roles table from RBAC_MATRIX", () => {
    render(<GuidebookDialog open onOpenChange={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "What each role can do" }));

    const row = (name: string) => screen.getByRole("row", { name: new RegExp(name) });
    const cells = (name: string) =>
      within(row(name))
        .getAllByRole("cell")
        .map((c) => c.textContent);

    expect(RBAC_MATRIX.weighments.void).toEqual(["admin", "manager"]);
    expect(cells("Mark a record as void")).toEqual(["Mark a record as void", "Yes", "Yes", "No"]);
    expect(cells("Correct a plate")).toEqual([
      "Correct a plate (automatic records)",
      "Any number of times",
      "Once per record",
      "Once per record",
    ]);
    expect(cells("Rename a center")).toEqual(["Rename a center", "Yes", "No", "No"]);
    expect(screen.queryByRole("row", { name: /Add manual entries/ })).toBeNull();
  });
});
