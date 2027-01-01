// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi, type MockInstance } from "vitest";
// Opening the date picker loads its panel, which could otherwise arrive after the tests end.
import "@/components/data-table/date-range-picker/range-picker-panel";
import { ActivitySummary } from "@/app/(dashboard)/_components/dashboard/activity-summary";
import { toast } from "@/components/ui/toast";
import { http } from "@/lib/http";
import { useDashboardRangeStore } from "@/stores/use-dashboard-range-store";
import { apiError } from "./helpers/api-error.ts";
import { renderWithClient } from "./helpers/query-client.tsx";

vi.mock("next/dynamic", async () => {
  const { RangePickerPanel } =
    await import("@/components/data-table/date-range-picker/range-picker-panel");
  return {
    default: (load: () => Promise<unknown>) =>
      String(load).includes("RangePickerPanel") ? RangePickerPanel : () => <p>chart</p>,
  };
});
vi.mock("@/components/ui/toast", () => ({ toast: { add: vi.fn() } }));
vi.mock("@/app/(dashboard)/_components/dashboard/activity-series", () => ({
  ACTIVITY_CHARTS: [{ title: "Entries" }],
  buildChart: () => ({}),
}));

let get: MockInstance<typeof http.get>;
beforeEach(() => {
  window.matchMedia = vi.fn(() => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  get = vi.spyOn(http, "get");
  vi.mocked(toast.add).mockClear();
  sessionStorage.clear();
  useDashboardRangeStore.setState(useDashboardRangeStore.getInitialState());
});
afterEach(() => void vi.useRealTimers());
const refresh = () => fireEvent.click(screen.getByRole("button", { name: "Refresh dashboard" }));

test("a failed refresh keeps the charts and says so in a toast", async () => {
  get.mockResolvedValueOnce({ data: { data: {} } });
  renderWithClient(<ActivitySummary heading={null} />);
  await screen.findByRole("button", { name: "Refresh dashboard" });

  get.mockRejectedValueOnce(apiError({ error: "Too many requests." }));
  refresh();

  await waitFor(() =>
    expect(toast.add).toHaveBeenCalledWith({
      type: "error",
      title: "Couldn't Refresh",
      description: "Too many requests.",
    }),
  );
  expect(screen.getByText("chart")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a first load that fails shows the error in place of the charts, without a toast", async () => {
  get.mockRejectedValue(apiError({ error: "Too many requests." }));
  renderWithClient(<ActivitySummary heading={null} />);
  expect(await screen.findByText("Too many requests.")).toBeTruthy();

  refresh();
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  expect(await screen.findByText("Too many requests.")).toBeTruthy();
  expect(toast.add).not.toHaveBeenCalled();
});

test("trying again keeps the error and the focus until the retry settles", async () => {
  get.mockRejectedValueOnce(apiError({ error: "Too many requests." }));
  renderWithClient(<ActivitySummary heading={null} />);
  const retry = await screen.findByRole("button", { name: "Try Again" });
  let fail: (error: unknown) => void = () => {};
  get.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));

  retry.focus();
  fireEvent.click(retry);

  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  expect(screen.queryByText("chart")).toBeNull();
  expect(retry.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(retry);

  await act(async () => fail(apiError({ error: "Still too many." })));
  expect(await screen.findByText("Still too many.")).toBeTruthy();
  expect(document.activeElement).toBe(retry);

  get.mockResolvedValue({ data: { data: {} } });
  fireEvent.click(retry);
  expect(await screen.findByText("chart")).toBeTruthy();
});

test.each([
  ["Today", "2026-09-08"],
  ["Last 7 Days", "2026-09-02"],
])("%s follows the calendar on a page left open", async (preset, nextFrom) => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 8, 7, 23, 50) });
  get.mockResolvedValue({ data: { data: {} } });
  renderWithClient(<ActivitySummary heading={null} />);
  const requested = (key: "from" | "to") => {
    const params = get.mock.lastCall?.[1]?.params as Record<string, string>;
    return new Date(params[key]).toLocaleDateString("en-CA");
  };
  const pick = async (name: string) => {
    fireEvent.click(screen.getByRole("button", { name: /^Date range/ }));
    fireEvent.click(await screen.findByRole("button", { name }));
  };
  await pick("Last 30 Days");
  await pick(preset);
  await waitFor(() => expect(requested("to")).toBe("2026-09-07"));

  vi.setSystemTime(new Date(2026, 8, 8, 6));
  refresh();

  await waitFor(() => expect(requested("to")).toBe("2026-09-08"));
  expect(requested("from")).toBe(nextFrom);
  expect(screen.getByRole("button", { name: /^Date range/ }).textContent).toContain(preset);
});
