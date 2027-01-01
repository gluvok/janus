// @vitest-environment jsdom
import { Activity } from "react";
import { render, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { useDashboardStats } from "@/app/(dashboard)/_components/dashboard/use-dashboard-stats";
import { http } from "@/lib/http";
import { newQueryClient } from "./helpers/query-client.tsx";

function Home({ day }: { day: number }) {
  useDashboardStats({ from: new Date(2026, 8, day) });
  return null;
}

test("opening Home asks for new numbers, and going back to a range just seen doesn't", async () => {
  const get = vi.spyOn(http, "get").mockResolvedValue({ data: { data: {} } });
  const client = newQueryClient();
  // Next keeps a page you left mounted in a hidden Activity.
  const page = (day: number, mode: "visible" | "hidden" = "visible") => (
    <QueryClientProvider client={client}>
      <Activity mode={mode}>
        <Home day={day} />
      </Activity>
    </QueryClientProvider>
  );
  const settled = (requests: number) =>
    waitFor(() => {
      expect(get).toHaveBeenCalledTimes(requests);
      expect(client.isFetching()).toBe(0);
    });

  const { rerender, unmount } = render(page(1));
  await settled(1);
  rerender(page(2));
  await settled(2);
  rerender(page(1));
  await settled(2);

  rerender(page(1, "hidden"));
  rerender(page(1));
  await settled(3);

  unmount();
  render(page(1));
  await settled(4);
});
