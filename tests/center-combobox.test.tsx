// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { CenterCombobox } from "@/components/forms/center-combobox";
import { SingleSelectCombobox } from "@/components/forms/single-select-combobox";
import { http } from "@/lib/http";
import { renderWithClient } from "./helpers/query-client.tsx";

vi.mock("@/lib/http", () => ({ http: { get: vi.fn() } }));

test("a center list that failed to load says so and can be retried", async () => {
  vi.mocked(http.get)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ data: { data: [{ id: 3, name: "North gate" }] } });
  renderWithClient(<CenterCombobox id="center" value={3} onChange={() => {}} />);

  fireEvent.click(await screen.findByRole("button", { name: "Retry loading centers" }));

  await waitFor(() =>
    expect(screen.getByRole<HTMLInputElement>("combobox").value).toBe("#3 North gate"),
  );
  expect(screen.queryByRole("button", { name: "Retry loading centers" })).toBeNull();
});

test("SingleSelectCombobox shows single ellipsis while loading centers", () => {
  render(
    <SingleSelectCombobox
      id="center"
      value={0}
      onChange={() => {}}
      items={[]}
      noun={{ one: "center", many: "centers" }}
      status="loading"
      onRetry={() => {}}
    />,
  );
  const input = screen.getByRole<HTMLInputElement>("combobox");
  expect(input.placeholder).toContain("Loading centers…");
  expect(input.placeholder).not.toContain("….");
});

test("the arrow button is named, and opens the list", async () => {
  render(
    <SingleSelectCombobox
      id="center"
      value={0}
      onChange={() => {}}
      items={[{ id: 3, name: "North gate" }]}
      noun={{ one: "center", many: "centers" }}
      status="ready"
      onRetry={() => {}}
    />,
  );
  const arrow = screen.getByRole("button", { name: "Show centers" });

  fireEvent.click(arrow);

  expect(await screen.findByRole("option", { name: /North gate/ })).toBeTruthy();
  expect(arrow.getAttribute("aria-expanded")).toBe("true");
});
