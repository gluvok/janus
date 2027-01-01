import { beforeEach, expect, test, vi } from "vitest";
import { supabase } from "../lib/supabase.ts";
import { ADMIN_PASSWORD, adminPanelRequest } from "./helpers/requests.ts";

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }));

const { GET } = await import("../app/api/admin/support/route.ts");

const list = (query = "", password?: string) =>
  GET(adminPanelRequest("GET", `support${query}`, undefined, password));

const message = (id: number) => ({
  id,
  message: `Message ${id}`,
  created_at: "2027-01-01T05:30:00Z",
  sender: { name: "Asha Rao", username: "asha", factory: { name: "Acme Sugar" } },
});

/** Stubs the one query, which answers with `rows`, and records how it was narrowed. */
function mockDb(rows: unknown[], error: unknown = null) {
  const query = Object.assign(Promise.resolve({ data: error ? null : rows, error }), {
    select: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => query),
    lt: vi.fn(() => query),
    overrideTypes: vi.fn(() => query),
  }) as never as Record<"select" | "order" | "limit" | "lt" | "overrideTypes", unknown>;
  vi.mocked(supabase.from).mockReturnValue(query as never);
  return query;
}

beforeEach(() => {
  vi.stubEnv("ADMIN_PANEL_PASSWORD", ADMIN_PASSWORD);
  vi.mocked(supabase.from).mockReset();
});

test("lists the newest messages with who sent them", async () => {
  const query = mockDb([message(8), message(7)]);

  const res = await list();

  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  expect(await res.json()).toEqual({ data: [message(8), message(7)], has_more: false });
  expect(supabase.from).toHaveBeenCalledWith("support_requests");
  expect(query.select).toHaveBeenCalledWith(
    "id, message, created_at, sender:users(name, username, factory:factories(name))",
  );
  expect(query.order).toHaveBeenCalledWith("id", { ascending: false });
  expect(query.lt).not.toHaveBeenCalled();
});

test("a full page says whether older messages exist", async () => {
  const query = mockDb(Array.from({ length: 51 }, (_, i) => message(100 - i)));

  const body = await (await list("?before=101")).json();

  expect(query.lt).toHaveBeenCalledWith("id", 101);
  expect(query.limit).toHaveBeenCalledWith(51);
  expect(body.data).toHaveLength(50);
  expect(body.data.at(-1).id).toBe(51);
  expect(body.has_more).toBe(true);
});

test("a wrong password is a 403, and reads nothing", async () => {
  expect((await list("", "wrong")).status).toBe(403);
  expect(supabase.from).not.toHaveBeenCalled();
});

test("an unknown or invalid parameter is a 400", async () => {
  expect((await list("?before=x")).status).toBe(400);
  expect((await list("?before=0")).status).toBe(400);
  expect((await list("?page=2")).status).toBe(400);
  expect(supabase.from).not.toHaveBeenCalled();
});

test("a database error is a 500 without its detail", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockDb([], { message: "relation support_requests" });

  const res = await list();

  expect(res.status).toBe(500);
  expect(JSON.stringify(await res.json())).not.toContain("support_requests");
});
