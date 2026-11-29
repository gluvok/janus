import { describe, expect, it, vi, beforeEach } from "vitest";
import { StatusCodes } from "http-status-codes";

const { mockFrom, mockRevoke, mockInvalidate } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockRevoke: vi.fn(),
  mockInvalidate: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({ supabase: { from: mockFrom } }));
vi.mock("@/lib/password", () => ({ hashPassword: vi.fn(async () => "hashed") }));
vi.mock("@/lib/auth", () => ({ invalidateAllUserSessionCache: mockInvalidate }));
vi.mock("@/lib/push-server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/push-server")>()),
  revokeUserPush: mockRevoke,
}));

import { supabase } from "@/lib/supabase";
import { SIGNED_OUT_PUSH } from "@/lib/push-server";
import { ServiceError, updateUserAccount } from "./service";

const stored = {
  id: 7,
  username: "ravi",
  name: "Ravi",
  role: "operator",
  factory_id: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
} as const;
const edit = { id: 7, name: "Ravi", role: "operator", username: "ravi", password: "" } as const;

/**
 * Stand-in for the two `users` queries updateUserAccount makes, in order: the read of the current
 * username, then the update. Both end in `maybeSingle`.
 */
function useUsers({
  read = { data: { username: stored.username }, error: null } as unknown,
  write = { data: stored, error: null } as unknown,
} = {}) {
  const q = {
    select: vi.fn(() => q),
    update: vi.fn(() => q),
    eq: vi.fn(() => q),
    maybeSingle: vi.fn().mockResolvedValueOnce(read).mockResolvedValueOnce(write),
  };
  mockFrom.mockReturnValue(q);
  return q;
}

describe("updateUserAccount signed-out alert", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockRevoke.mockResolvedValue(undefined);
  });

  it("alerts the user's devices once, after the update, when the password changes", async () => {
    const q = useUsers();

    const updated = await updateUserAccount({ ...edit, password: "new_password" }, 1);

    expect(updated).toEqual(stored);
    expect(mockRevoke).toHaveBeenCalledTimes(1);
    expect(mockRevoke).toHaveBeenCalledWith(7, supabase, SIGNED_OUT_PUSH);
    expect(mockRevoke.mock.invocationCallOrder[0]).toBeGreaterThan(
      q.update.mock.invocationCallOrder[0],
    );
    expect(mockInvalidate).toHaveBeenCalledWith(7);
  });

  it("alerts the user's devices when only the username changes", async () => {
    useUsers({ write: { data: { ...stored, username: "ravi.k" }, error: null } });

    await updateUserAccount({ ...edit, username: "ravi.k" }, 1);

    expect(mockRevoke).toHaveBeenCalledTimes(1);
    expect(mockRevoke).toHaveBeenCalledWith(7, supabase, SIGNED_OUT_PUSH);
  });

  it("sends no alert when only the role or name changes", async () => {
    useUsers({ write: { data: { ...stored, role: "manager", name: "Ravi K" }, error: null } });

    await updateUserAccount({ ...edit, role: "manager", name: "Ravi K" }, 1);

    expect(mockRevoke).not.toHaveBeenCalled();
    expect(mockInvalidate).toHaveBeenCalledWith(7);
  });

  it("sends no alert when the update fails", async () => {
    useUsers({ write: { data: null, error: { code: "XX000" } } });

    await expect(updateUserAccount({ ...edit, password: "new_password" }, 1)).rejects.toThrow(
      "Failed to update user.",
    );

    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it("sends no alert when the username is already taken", async () => {
    useUsers({ write: { data: null, error: { code: "23505" } } });

    await expect(updateUserAccount({ ...edit, username: "taken" }, 1)).rejects.toMatchObject({
      statusCode: StatusCodes.CONFLICT,
    });

    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it("sends no alert when the user is not found", async () => {
    useUsers({ read: { data: null, error: null }, write: { data: null, error: null } });

    await expect(updateUserAccount({ ...edit, password: "new_password" }, 1)).rejects.toMatchObject(
      { statusCode: StatusCodes.NOT_FOUND },
    );

    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it("changes nothing when the current username cannot be read", async () => {
    const q = useUsers({ read: { data: null, error: { code: "XX000" } } });

    const failure = updateUserAccount({ ...edit, username: "ravi.k" }, 1);

    await expect(failure).rejects.toBeInstanceOf(ServiceError);
    expect(q.update).not.toHaveBeenCalled();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it("still succeeds when the alert rejects", async () => {
    useUsers();
    mockRevoke.mockRejectedValue(new Error("push down"));

    const updated = await updateUserAccount({ ...edit, password: "new_password" }, 1);

    expect(updated).toEqual(stored);
    expect(console.error).toHaveBeenCalledWith("Signed-out alert failed:", expect.any(Error));
  });
});
