import { defineAuth } from "void/auth";
import { username } from "better-auth/plugins";

// Staff sign in with a username; email is required by Better Auth but unused (seeds fill a
// placeholder). Accounts are created only by onboarding with a default password, so sign-up is
// off. role and factoryId are set by seeds and admins, never by request input.
export default defineAuth(({ defaults }) => ({
  ...defaults,
  emailAndPassword: { ...defaults.emailAndPassword, enabled: true, disableSignUp: true },
  plugins: [...(defaults.plugins ?? []), username()],
  user: {
    ...defaults.user,
    additionalFields: {
      role: { type: ["admin", "manager", "operator"], required: true, input: false },
      factoryId: { type: "number", required: true, input: false, index: true },
    },
  },
}));
