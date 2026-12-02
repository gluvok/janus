import { describe, expect, it, vi, beforeEach } from "vitest";
import { Role, TicketStatus } from "@/lib/constants/enums";
import { NextRequest } from "next/server";

vi.mock("@/db/helpers", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db/helpers")>();
  return {
    ...actual,
    withAuth: <T>(handler: T) => handler,
  };
});

import { GET, POST } from "./route";

type RawHandler = (
  request: Request,
  user: { sub: string; role: Role; factory_id: number },
  db: unknown,
  context: { params: Promise<Record<string, string>> },
) => Promise<Response>;

const adminUser = { sub: "1", role: Role.ADMIN, factory_id: 1 };
const operatorUser = { sub: "2", role: Role.OPERATOR, factory_id: 1 };
const hardwareUser = { sub: "3", role: Role.HARDWARE, factory_id: 1 };
const context = { params: Promise.resolve({}) };

describe("Tickets API route handlers (/api/tickets)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("GET /api/tickets", () => {
    it("rejects hardware roles", async () => {
      const req = new NextRequest("http://localhost/api/tickets");
      const response = await (GET as unknown as RawHandler)(req, hardwareUser, {}, context);
      expect(response.status).toBe(403);
    });

    it("fetches tickets filtered by factory", async () => {
      const mockQuery: Record<string, unknown> = {};
      mockQuery.select = vi.fn(() => mockQuery);
      mockQuery.order = vi.fn(() => mockQuery);
      mockQuery.eq = vi.fn(() => mockQuery);
      mockQuery.is = vi.fn(() => mockQuery);
      mockQuery.range = vi.fn().mockResolvedValue({
        data: [
          {
            id: 101,
            concern: "Weight issue on vehicle",
            status: TicketStatus.PENDING,
            entry_id: 1,
            weighment_id: null,
            user_id: 2,
            users: { id: 2, name: "Operator", username: "op1", factory_id: 1 },
          },
        ],
        count: 1,
        error: null,
      });

      const mockDb = { from: vi.fn(() => mockQuery) };
      const req = new NextRequest("http://localhost/api/tickets?status=pending&user_id=2");
      const response = await (GET as unknown as RawHandler)(req, adminUser, mockDb, context);

      expect(response.status).toBe(200);
      const json = await response.json();
      expect(json.data).toHaveLength(1);
      expect(json.data[0].id).toBe(101);
      expect(mockQuery.eq).toHaveBeenCalledWith("users.factory_id", 1);
      expect(mockQuery.eq).toHaveBeenCalledWith("status", "pending");
      expect(mockQuery.eq).toHaveBeenCalledWith("user_id", 2);
    });
  });

  describe("POST /api/tickets", () => {
    it("rejects hardware users from creating tickets", async () => {
      const req = new NextRequest("http://localhost/api/tickets", {
        method: "POST",
        body: JSON.stringify({ entry_id: 1, concern: "Something is wrong here" }),
      });
      const response = await (POST as unknown as RawHandler)(req, hardwareUser, {}, context);
      expect(response.status).toBe(403);
    });

    it("creates ticket linked to an entry", async () => {
      const mockDb = {
        from: vi.fn((table: string) => {
          if (table === "entries") {
            const q: Record<string, unknown> = {};
            q.select = vi.fn(() => q);
            q.eq = vi.fn(() => q);
            q.is = vi.fn(() => q);
            q.maybeSingle = vi.fn().mockResolvedValue({
              data: { id: 1, factory_id: 1 },
              error: null,
            });
            return q;
          }
          if (table === "tickets") {
            const q: Record<string, unknown> = {};
            q.insert = vi.fn(() => q);
            q.select = vi.fn(() => q);
            q.single = vi.fn().mockResolvedValue({
              data: {
                id: 102,
                concern: "Discrepancy on gross weight",
                status: TicketStatus.PENDING,
                entry_id: 1,
                weighment_id: null,
                user_id: 2,
              },
              error: null,
            });
            return q;
          }
          return {};
        }),
      };

      const req = new NextRequest("http://localhost/api/tickets", {
        method: "POST",
        body: JSON.stringify({ entry_id: 1, concern: "Discrepancy on gross weight" }),
      });

      const response = await (POST as unknown as RawHandler)(req, operatorUser, mockDb, context);
      expect(response.status).toBe(201);
      const json = await response.json();
      expect(json.data.id).toBe(102);
      expect(json.data.status).toBe(TicketStatus.PENDING);
    });
  });
});
