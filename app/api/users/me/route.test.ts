import { describe, expect, it, vi, beforeEach } from "vitest";
import { SESSION_HEADER_KEYS } from "@/lib/security";

const { mockFrom, mockRevoke } = vi.hoisted(() => ({ mockFrom: vi.fn(), mockRevoke: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: mockFrom } }));
vi.mock("@/lib/password", () => ({
  hashPassword: vi.fn(async () => "hashed"),
  verifyPassword: vi.fn(async () => true),
}));
vi.mock("@/lib/push-server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/push-server")>()),
  revokeUserPush: mockRevoke,
}));

import { supabase } from "@/lib/supabase";
import { SIGNED_OUT_PUSH } from "@/lib/push-server";
import { PATCH } from "./route";

const USER_ID = 5;
const stored = {
  id: USER_ID,
  username: "oper",
  name: "Op",
  role: "operator",
  factory_id: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

/** What proxy.ts injects for the logged-in user. */
function session() {
  const values: Record<(typeof SESSION_HEADER_KEYS)[number], string> = {
    "x-user-id": String(USER_ID),
    "x-factory-id": "1",
    "x-user-role": "operator",
    "x-user-name": "Op",
    "x-user-username": "oper",
    "x-user-created-at": "2026-01-01T00:00:00Z",
    "x-user-updated-at": "2026-01-01T00:00:00Z",
    "x-factory-name": "Mill",
    "x-factory-receipt-images": "2",
    "x-factory-created-at": "2026-01-01T00:00:00Z",
    "x-factory-updated-at": "2026-01-01T00:00:00Z",
  };
  return values;
}

const patch = (body: Record<string, unknown>) =>
  PATCH(
    new Request("http://localhost/api/users/me", {
      method: "PATCH",
      headers: session(),
      body: JSON.stringify(body),
    }),
  );

/** `single` is the current-password lookup; `maybeSingle` is updateUserAccount's read, then its update. */
function useUsers(updated: Record<string, unknown> = stored) {
  const q = {
    select: vi.fn(() => q),
    update: vi.fn(() => q),
    eq: vi.fn(() => q),
    single: vi.fn().mockResolvedValue({ data: { password_hash: "old" }, error: null }),
    maybeSingle: vi
      .fn()
      .mockResolvedValueOnce({ data: { username: stored.username }, error: null })
      .mockResolvedValueOnce({ data: updated, error: null }),
  };
  mockFrom.mockReturnValue(q);
}

describe("PATCH /api/users/me signed-out alert", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockRevoke.mockResolvedValue(undefined);
  });

  it("alerts the user's devices exactly once when they change their own password", async () => {
    useUsers();

    const res = await patch({
      name: "Op",
      username: "oper",
      password: "new_password",
      current_password: "old_password",
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ reauth: true });
    expect(mockRevoke).toHaveBeenCalledTimes(1);
    expect(mockRevoke).toHaveBeenCalledWith(USER_ID, supabase, SIGNED_OUT_PUSH);
  });

  it("alerts the user's devices when they change their own username", async () => {
    useUsers({ ...stored, username: "oper.k" });

    const res = await patch({ name: "Op", username: "oper.k" });

    expect(res.status).toBe(200);
    expect(mockRevoke).toHaveBeenCalledTimes(1);
    expect(mockRevoke).toHaveBeenCalledWith(USER_ID, supabase, SIGNED_OUT_PUSH);
  });

  it("sends no alert when they change only their name", async () => {
    useUsers({ ...stored, name: "Op K" });

    const res = await patch({ name: "Op K", username: "oper" });

    expect(res.status).toBe(200);
    expect(mockRevoke).not.toHaveBeenCalled();
  });
});
