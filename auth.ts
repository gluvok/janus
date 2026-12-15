import { defineAuth } from "void/auth";
import { username } from "better-auth/plugins";

// Every endpoint of better-auth@1.7.30 (getEndpoints in better-auth/dist/api/index.mjs:115-148)
// plus the username plugin (plugins/username/index.mjs), except /sign-in/username (called by
// routes/api/login.ts) and /get-session. Better Auth answers these 404 (api/index.mjs:169-171).
// tests/auth/auth-config.test.ts fails when an upgrade adds an endpoint missing here.
// Better Auth matches exactly, so /callback/:id and /reset-password/:token stay reachable with a
// concrete value; the middleware 404 is the layer for those.
const DISABLED_PATHS = [
  "/account-info",
  "/callback/:id",
  "/change-email",
  "/change-password",
  "/delete-user",
  "/delete-user/callback",
  "/error",
  "/get-access-token",
  "/is-username-available",
  "/link-social",
  "/list-accounts",
  "/list-sessions",
  "/ok",
  "/refresh-token",
  "/request-password-reset",
  "/reset-password",
  "/reset-password/:token",
  "/revoke-other-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/send-verification-email",
  "/sign-in/email",
  "/sign-in/social",
  "/sign-out",
  "/sign-up/email",
  "/unlink-account",
  "/update-session",
  "/update-user",
  "/verify-email",
  "/verify-password",
];

// Staff sign in with a username; email is required by Better Auth but unused (seeds fill a
// placeholder). Accounts are created only by onboarding with a default password, so sign-up is
// off. role and factoryId are set by seeds and admins, never by request input.
export default defineAuth(({ defaults }) => ({
  ...defaults,
  disabledPaths: DISABLED_PATHS,
  emailAndPassword: { ...defaults.emailAndPassword, enabled: true, disableSignUp: true },
  // Sessions are read from D1 on every request, so a revoked session is refused at once.
  session: { ...defaults.session, cookieCache: { enabled: false } },
  // Void's defaults carry no plugins; listing the plugin alone keeps its type, so AuthUser has
  // username and displayUsername (a spread of BetterAuthPlugin[] widens it away).
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 50,
      usernameValidator: (u) => /^[a-z0-9_.-]+$/i.test(u),
    }),
  ],
  user: {
    ...defaults.user,
    additionalFields: {
      role: { type: ["admin", "manager", "operator"], required: true, input: false },
      factoryId: { type: "number", required: true, input: false, index: true },
    },
  },
}));
