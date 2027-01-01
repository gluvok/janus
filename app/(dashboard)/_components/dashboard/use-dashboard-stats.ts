import { useQuery } from "@tanstack/react-query";
import { endOfDay, startOfDay } from "date-fns";
import { useKeepPreviousData } from "@/hooks/use-keep-previous-data";
import { http } from "@/lib/http";
import { queryKeys } from "@/lib/query-keys";
import type { DashboardStats } from "@/lib/schemas/dashboard";
import type { DayRange } from "./day-range";

/** The activity totals for the days in `range`, from the start of the first to the end of the last. */
export function useDashboardStats(range: DayRange) {
  const from = startOfDay(range.from).toISOString();
  const to = endOfDay(range.to ?? range.from).toISOString();
  // The last numbers stay in the charts while another range loads.
  const keepPreviousData = useKeepPreviousData();
  return useQuery({
    queryKey: queryKeys.dashboard(from, to),
    queryFn: async ({ signal }) => {
      const res = await http.get<{ data: DashboardStats }>("/api/dashboard", {
        params: { from, to },
        signal,
      });
      return res.data.data;
    },
    // Records may have changed on another page, so opening Home always asks again; switching back
    // to a range seen in the last 30 seconds doesn’t.
    staleTime: 30_000,
    refetchOnMount: "always",
    ...keepPreviousData,
  });
}
