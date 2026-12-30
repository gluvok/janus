import fc from "fast-check";
import { describe, expect, test } from "vitest";

import { buildUpdateMePayload } from "@/components/layout/dialogs/account/build-update-payload";
import { createUpdateMeSchema, type UpdateMeInput } from "@/schemas/users";

const CURRENT = "admin1";
const base: UpdateMeInput = { name: "Admin", username: CURRENT, currentPassword: "", password: "" };

describe("buildUpdateMePayload", () => {
  test("a name-only change sends no password keys, even a typed current password", () => {
    const payload = buildUpdateMePayload(
      { ...base, name: "Admin Two", currentPassword: "stale" },
      CURRENT,
    );

    expect(payload).toEqual({ name: "Admin Two", username: CURRENT });
  });

  test("a username change carries the current password", () => {
    const payload = buildUpdateMePayload(
      { ...base, username: "admin2", currentPassword: "old-secret" },
      CURRENT,
    );

    expect(payload).toEqual({ name: "Admin", username: "admin2", currentPassword: "old-secret" });
  });

  test("the password pair is sent byte for byte, never trimmed", () => {
    const payload = buildUpdateMePayload(
      { ...base, currentPassword: "  old pass\t", password: " new secret " },
      CURRENT,
    );

    expect(payload.currentPassword).toBe("  old pass\t");
    expect(payload.password).toBe(" new secret ");
  });

  test("a password-only change still passes the server's strict schema", () => {
    // PATCH /api/users/me parses createUpdateMeSchema, where name and username are required.
    const payload = buildUpdateMePayload(
      { ...base, currentPassword: "old-secret", password: "new-secret" },
      CURRENT,
    );

    expect(createUpdateMeSchema(CURRENT).safeParse(payload).success).toBe(true);
  });

  test("any typed password pair survives unchanged", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 128 }),
        fc.string({ minLength: 1, maxLength: 128 }),
        (currentPassword, password) => {
          const payload = buildUpdateMePayload({ ...base, currentPassword, password }, CURRENT);
          expect(payload.password).toBe(password);
          expect(payload.currentPassword).toBe(currentPassword);
        },
      ),
    );
  });

  test("with no new password and the same username, no password key is ever sent", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 128 }), (currentPassword) => {
        const payload = buildUpdateMePayload({ ...base, currentPassword }, CURRENT);
        expect(Object.keys(payload).sort()).toEqual(["name", "username"]);
      }),
    );
  });
});
