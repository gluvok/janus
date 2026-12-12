import { defineAuth } from "void/auth";
import { username } from "better-auth/plugins";

// Staff sign in with a username; email is required by Better Auth but unused (seeds fill a
// placeholder). role and factoryId are set by seeds and admins, never by sign-up input.
export default defineAuth(({ defaults }) => ({
  ...defaults,
  plugins: [...(defaults.plugins ?? []), username()],
  user: {
    ...defaults.user,
    additionalFields: {
      role: { type: ["admin", "manager", "operator"], required: true, input: false },
      factoryId: { type: "number", required: true, input: false, index: true },
    },
  },
}));
