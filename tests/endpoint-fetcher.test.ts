import { expect, test, vi } from "vitest";
import { endpointFetcher } from "@/hooks/data-table/endpoint-fetcher";
import { http } from "@/lib/http";

vi.mock("@/lib/http", () => ({ http: { get: vi.fn() } }));

test("reads the snake_case total_count the table endpoints send", async () => {
  vi.mocked(http.get).mockResolvedValue({ data: { data: [{ id: 1 }], total_count: 42 } });
  const signal = new AbortController().signal;
  const result = await endpointFetcher<{ id: number }>("/api/centers")({ page_size: 15 }, signal);
  expect(http.get).toHaveBeenCalledWith("/api/centers", { params: { page_size: 15 }, signal });
  expect(result).toEqual({ data: [{ id: 1 }], totalCount: 42 });
});
