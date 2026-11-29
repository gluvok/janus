# Push Sign-out Alerts and Install Prompt Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use executing-plans to implement this plan task-by-task. Tracks A and B run in parallel subagents, each loading `ponytail` plus one special skill. Every file is owned by exactly one track.

**Goal:** Club device pushes by kind, cut alerts to devices whose sessions an admin revoked (and tell them why), deliver pushes promptly on idle Android phones, and make the dashboard easy to install as an app.

**Architecture:** Push sending moves out of the dispatch route into `lib/push-server.ts`, so the entry/weighment fan-out and the new "signed out" alert share one sender, which also sets `urgency: "high"`. `deleteAllUserSessions` (the one function every revoke path calls) now also removes the user's push subscriptions; callers that revoke because credentials changed pass a notice, which is pushed to those devices before the subscriptions are deleted. Installing relies on the browser: Chrome's own install banner on Android, our button in the bell popover, and Add to Home Screen steps in the existing one-per-visit dialog on iPhone, where the site can't be installed for the user.

**Tech Stack:** Next.js 16 (App Router, `proxy.ts` on Node), `web-push`, Supabase (`@/db`), Vitest + happy-dom, oxlint/oxfmt, pnpm.

**Who uses this:** weighbridge and factory staff (operators, managers) and the factory's customers, mostly on budget Android phones (Xiaomi, Oppo, Vivo, Realme), a few iPhones, and office PCs. Only transactional and security alerts: no marketing, no re-engagement, no images.

---

### Task 0: Commit the device-push clubbing already in the working tree (lead)

**Files:** `public/sw.js`, `app/api/push/dispatch/route.ts`, `app/api/push/dispatch/route.test.ts` (already edited)

Pushes now carry `tag: kind` and `group: "entries" | "weighments"`. The service worker replaces the showing notification with "N new entries" and opens the list once N > 1. The bell is unchanged.

```bash
pnpm test app/api/push/dispatch/route.test.ts   # expect PASS
git add public/sw.js app/api/push/dispatch/route.ts app/api/push/dispatch/route.test.ts
git commit -m "feat: club device pushes into one counted alert per kind"
```

---

## Track B: server push (subagent: `ponytail` + `security-review`)

Owns: `lib/push-server.ts` (new), `lib/push-server.test.ts` (new), `app/api/push/dispatch/route.ts`, `app/api/push/dispatch/route.test.ts`, `lib/auth/session.ts`, `lib/auth/session.test.ts`, `app/api/users/[id]/route.ts` + test, `app/api/customers/[id]/route.ts` + test.

### Task B1: Shared sender with urgency high

**Step 1: Write the failing test.** Create `lib/push-server.test.ts`. Mock `web-push` the same way `app/api/push/dispatch/route.test.ts` does, and mock `@/db` with `createMockSupabase` from `@/tests/test-utils`. Cases:

- `sendPush(subs, payload)` calls `sendNotification` once per sub with `{ TTL: 7 * 24 * 60 * 60, urgency: "high" }` and the JSON payload.
- A 410 rejection deletes that endpoint from `push_subscriptions` and is counted in `removed`. Returns `{ sent, removed }`.
- It throws when any of `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` or `VAPID_SUBJECT` is unset.

**Step 2:** `pnpm test lib/push-server.test.ts`. Expect FAIL (module missing).

**Step 3: Implement `lib/push-server.ts`** by moving the send, prune and VAPID setup out of the dispatch route:

```ts
/**
 * @file lib/push-server.ts
 * @description Sends Web Push to stored subscriptions and drops the ones the browser has discarded.
 */
import webpush from "web-push";
import { supabase } from "@/db";
import { NOTIFICATION_WINDOW_DAYS } from "@/lib/notifications";

// How long the push service holds an alert for an offline device. Same window as the bell.
const TTL_SECONDS = NOTIFICATION_WINDOW_DAYS * 24 * 60 * 60;
const GONE = new Set([404, 410]); // the browser dropped the subscription

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag: string; group?: string };

export async function sendPush(subs: PushSub[], payload: PushPayload, client = supabase) {
  const {
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: pub,
    VAPID_PRIVATE_KEY: priv,
    VAPID_SUBJECT: subject,
  } = process.env;
  if (!pub || !priv || !subject) throw new Error("VAPID env vars are not set");
  webpush.setVapidDetails(subject, pub, priv);
  const body = JSON.stringify(payload);
  // urgency high: Android in Doze holds "normal" pushes until its next maintenance window.
  const results = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        body,
        { TTL: TTL_SECONDS, urgency: "high" },
      ),
    ),
  );
  // ...collect GONE endpoints, delete them, log the rest (moved unchanged from the route)...
  return { sent, removed: gone.length };
}
```

**Step 4: Slim the dispatch route.** Keep the secret check, body parsing, recipient query and the env-missing 500. Replace the send block with `return NextResponse.json(await sendPush(targets, payload))`. Drop the now-unused `webpush`, `TTL_SECONDS` and `GONE`. Update `route.test.ts`: options become `{ TTL: 7 * 24 * 60 * 60, urgency: "high" }`, and the other assertions stay as they are.

**Step 5:** `pnpm test lib/push-server.test.ts app/api/push/dispatch`. Expect PASS. Commit: `fix: send pushes as high urgency so idle Android phones get them at once`.

### Task B2: Revoking sessions also revokes push, with an optional notice

**Step 1: Write the failing tests.**

- `lib/push-server.test.ts`, `revokeUserPush(userId, client, notice?)`:
  - with a notice: selects the user's subs, calls `sendPush` with the notice, _then_ deletes `push_subscriptions` where `user_id = userId`;
  - without a notice: deletes without sending;
  - when the send throws (VAPID missing, network error), the delete still runs and nothing rethrows.
- `lib/auth/session.test.ts`: `vi.mock("@/lib/push-server")`. `deleteAllUserSessions(42, client)` calls `revokeUserPush(42, client, undefined)`, and `deleteAllUserSessions(42, client, SIGNED_OUT_PUSH)` passes the notice through.

**Step 2:** Run both. Expect FAIL.

**Step 3: Implement.** In `lib/push-server.ts`:

```ts
/** Pushed to every device of a user whose sessions an admin revoked over a credential change. */
export const SIGNED_OUT_PUSH: PushPayload = {
  title: "Signed out of gluvok",
  body: "Your password or username was changed, so this device was signed out. Sign in again to keep getting alerts.",
  url: "/login",
  tag: "signed-out",
};

/** Stops all alerts to a user's devices, telling them why first when a notice is given. Never throws. */
export async function revokeUserPush(userId: number, client = supabase, notice?: PushPayload) {
  if (notice) {
    try {
      const { data, error } = await client
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("user_id", userId);
      if (error) throw error;
      await sendPush(data ?? [], notice, client);
    } catch (e) {
      console.error("Signed-out push failed:", e); // the sign-out itself must still go through
    }
  }
  const { error } = await client.from("push_subscriptions").delete().eq("user_id", userId);
  if (error) console.error("Removing revoked push subscriptions failed:", error);
}
```

In `lib/auth/session.ts`, give `deleteAllUserSessions` a third parameter, `notice?: PushPayload` (type-only import), and finish with:

```ts
// Dynamic import keeps web-push out of proxy.ts, which imports this module on every request.
const { revokeUserPush } = await import("@/lib/push-server");
await revokeUserPush(userId, client, notice);
```

**Step 4: Pass the notice only where credentials changed.**

- `app/api/users/[id]/route.ts` (`if (isPasswordUpdated || isUsernameUpdated)`, about line 114): `deleteAllUserSessions(entityId, client, SIGNED_OUT_PUSH)`.
- `app/api/customers/[id]/route.ts` (the `if (passwordHash)` branch, about line 78): the same with `targetUserId`.
- The user and customer delete paths keep the two-argument call. Their subscriptions are deleted silently, because a removed account has nothing to sign back into.

Add one assertion per route test showing the password-change path triggers the push revoke. Follow the mocking each test already uses, and mock `@/lib/push-server` if the real one gets in the way.

**Step 5:** `pnpm test lib app/api`. Expect PASS. Commit: `feat: tell devices they were signed out when an admin changes the login, and stop their alerts`.

`security-review` focus for this track: the notice reaches only the target user's own subscriptions (`eq("user_id")`), it contains no personal data, a push failure can't block or roll back the revocation, and `/login` is same-origin (the SW already enforces this).

---

## Track A: install prompt (subagent: `ponytail` + `progressive-web-app`)

Owns: `hooks/use-install-prompt.ts` (new) + test, `components/notification-prompt.tsx`, `components/notification-bell.tsx` and their tests.

Native first: we do **not** call `preventDefault()` on `beforeinstallprompt`, so Chrome on Android still shows its own install banner. We only keep the event so the bell can offer Install later.

### Task A1: `useInstallPrompt`

**Step 1: Write the failing test** `hooks/use-install-prompt.test.ts` (happy-dom):

- dispatching a `beforeinstallprompt` event whose `prompt()` resolves gives `{ canInstall: true }`, and `install()` calls `prompt()` once and then reports `canInstall: false`;
- `appinstalled` sets `canInstall: false`;
- `isIosBrowser()` is true for an iPhone UA, and for `MacIntel` with `maxTouchPoints > 1` (iPad), when not running standalone. It is false when `matchMedia("(display-mode: standalone)")` matches or `navigator.standalone` is true.

**Step 2:** Run it. Expect FAIL.

**Step 3: Implement** with a module-level listener, so an event fired before React mounts isn't lost:

```ts
"use client";
// Chrome/Edge fire beforeinstallprompt once the site is installable; no event = installed or not offered.
type InstallEvent = Event & { prompt: () => Promise<void> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    deferred = e as InstallEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}
export function useInstallPrompt() {
  /* useSyncExternalStore over `deferred`; install() = prompt then clear */
}
/** iPhone/iPad Safari: the site can't install itself, the user must use Share → Add to Home Screen. */
export function isIosBrowser(): boolean {
  /* UA + iPadOS check, minus standalone */
}
```

**Step 4:** Run it. Expect PASS. Commit: `feat: keep the browser's install prompt for an Install app button`.

### Task A2: Show it where users already look

**Step 1: Write the failing tests.**

- `components/notification-bell.test.tsx`: when `useInstallPrompt` returns `canInstall: true`, the popover shows an "Install app on this device" button that calls `install`. When it's false, the button isn't there.
- `components/notification-prompt.test.tsx` (new or existing): with `state="unsupported"` and `isIosBrowser()` true, the once-per-visit dialog says to add gluvok to the Home Screen (Share → Add to Home Screen, then open it from the icon to get alerts) and shows only an "OK" button. It still renders nothing for `"granted"` or `"denied"`.

**Step 2:** Run them. Expect FAIL.

**Step 3: Implement.**

- `notification-bell.tsx`: in the popover footer, next to `<PushStatus>`, render the install button with the same `cls` row styling as "Turn on alerts for this device" when `canInstall`.
- `notification-prompt.tsx`: open when `state === "default"` (unchanged) **or** when `state === "unsupported" && isIosBrowser()`, with the same sessionStorage dismissal. In the iOS case, use the Home Screen copy. Keep the existing `BellRing` dialog markup; don't build a new component.

**Step 4:** Run them. Expect PASS. Commit: `feat: offer install from the bell and show iPhone users how to add to Home Screen`.

---

### Task C: README (lead, after both tracks)

In `README.md` → _Device Notifications_, add:

- alerts of one kind stack into one notification ("3 new entries"), and tapping it opens the list;
- when an admin changes someone's password or username, their devices get a "Signed out" alert and stop receiving alerts until they sign in again;
- install: Chrome shows its own banner on Android, the bell has "Install app", and iPhone users are shown the Add to Home Screen steps;
- budget Android phones (Xiaomi, Oppo, Vivo, Realme) may block alerts while Chrome is closed: set Chrome's battery use to Unrestricted and allow autostart.

Commit: `docs: device alert stacking, sign-out alerts, install`.

### Task D: no-ai-slop review (lead)

Run the `no-ai-slop` skill over `git diff feat/web-push-notifications...HEAD`: no comments that restate the code, no speculative params, no swallowed errors (each `catch` logs and has a reason), no tests that only assert mocks. Fix the findings and commit `refactor: trim slop from push sign-out and install`.

### Task E: verification-loop (lead)

Run the `verification-loop` skill. All of these must pass cleanly (AGENTS.md §5):

```bash
pnpm run lint:fix      # 0 errors, 0 warnings
pnpm run fmt:check     # clean (ignore the untracked docs/plans/2026-11-29-pr13-14-merge-check.md)
pnpm run type-check    # 0 errors
pnpm test              # all pass
pnpm run build         # exit 0
```

Loop on fixes until all five are green. Then push and open a PR with base `feat/web-push-notifications`.

**Skipped on purpose (YAGNI for this audience):** per-user alert settings, quiet hours, notification action buttons, rich images, marketing or re-engagement pushes, a custom install banner on Android (Chrome's own covers it), and a pg_cron cleanup.
