import "server-only";
import { limiter } from "./limiter";

const MINUTE = 60;
const FIFTEEN_MINUTES = 15 * MINUTE;

/** Wrong usernames or passwords for one username from one address. */
export const loginFailureLimiter = limiter("login_fail", 5, FIFTEEN_MINUTES, FIFTEEN_MINUTES);

/** Every login attempt from one address, right or wrong. */
export const loginAttemptLimiter = limiter("login_ip", 30, FIFTEEN_MINUTES);
// Its own budget, so signing out never uses up the attempts left for signing in.
export const logoutLimiter = limiter("logout_ip", 30, FIFTEEN_MINUTES);

// Every limiter below is keyed per user (or per center for the device route), so one
// person's use never eats into another's.

/** Readings posted by one center's weighbridge. About 5 an hour, bursts of 2 a minute, and
 * offline catch-up posts one after another; the device waits and retries on a 429. */
export const deviceLimiter = limiter("device", 20, MINUTE);

/** Uses of one wrong x-api-key from one address. Counted per key, so a device set up with a wrong
 * key can't lock out the others on its network. */
export const deviceKeyFailureLimiter = limiter(
  "device_key_fail",
  10,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Wrong device keys from one address, whatever the key: stops a caller that keeps changing it. */
export const deviceAddressFailureLimiter = limiter(
  "device_address_fail",
  200,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Reads by one factory's own systems through /api/v1, across entries and weighments. */
export const factoryApiLimiter = limiter("factory_api", 60, MINUTE);

/** The same two counts for wrong factory keys. Kept apart from the device ones, so a misconfigured
 * factory system can't lock out the weighbridges on the same network. */
export const factoryKeyFailureLimiter = limiter(
  "factory_key_fail",
  10,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

export const factoryAddressFailureLimiter = limiter(
  "factory_address_fail",
  200,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Every request to the onboarding panel's API from one address, right password or wrong. */
export const adminPanelLimiter = limiter("admin_panel", 5, MINUTE);

/** Wrong passwords for the onboarding panel from one address. */
export const adminPasswordFailureLimiter = limiter(
  "admin_password_fail",
  5,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Typed in by staff, with photos. */
export const manualEntryCreateLimiter = limiter("manual_entry_create", 5, MINUTE);
export const manualWeighmentCreateLimiter = limiter("manual_weighment_create", 5, MINUTE);

/** Voids across entries and weighments, both modes. */
export const voidLimiter = limiter("void", 5, MINUTE);

/** Plate corrections on automatic entries and weighments. */
export const plateCorrectionLimiter = limiter("plate_correction", 5, MINUTE);

export const centerUpdateLimiter = limiter("center_update", 5, MINUTE);
/** Regenerating a center's device key; ten replaces every key of a usual factory in one go. */
export const centerKeyRegenerateLimiter = limiter("center_key_regenerate", 10, 10 * MINUTE);
export const factoryUpdateLimiter = limiter("factory_update", 5, 10 * MINUTE);

/** Regenerating the factory's /api/v1 key in Factory Settings. */
export const factoryKeyRegenerateLimiter = limiter("factory_key_regenerate", 3, 10 * MINUTE);

/** Adding, editing and removing users. */
export const userWriteLimiter = limiter("user_write", 10, MINUTE);

/** The account dialog's save. */
export const accountUpdateLimiter = limiter("account_update", 5, FIFTEEN_MINUTES);

/** Wrong current passwords in the account dialog. */
export const accountPasswordFailureLimiter = limiter(
  "account_password_fail",
  5,
  FIFTEEN_MINUTES,
  FIFTEEN_MINUTES,
);

/** Support messages. */
export const supportLimiter = limiter("support", 5, 60 * MINUTE);

/** Table reads: search, filters, paging and refresh. Each table counts on its own. */
const tableRead = (name: string) => limiter(`read_${name}`, 30, MINUTE);
export const tableReadLimiters = {
  entriesAutomatic: tableRead("entries_automatic"),
  entriesManual: tableRead("entries_manual"),
  weighmentsAutomatic: tableRead("weighments_automatic"),
  weighmentsManual: tableRead("weighments_manual"),
  changesAutomatic: tableRead("changes_automatic"),
  changesManual: tableRead("changes_manual"),
  centers: tableRead("centers"),
  users: tableRead("users"),
};

/** The homepage activity summary: a load or date change every 6 seconds. */
export const dashboardReadLimiter = limiter("read_dashboard", 10, MINUTE);

/** The signed-in user's own record and factory settings. */
export const accountReadLimiter = limiter("read_account", 30, MINUTE);
export const factoryReadLimiter = limiter("read_factory", 10, MINUTE);

/** Health checks, per address: the keep-warm cron sends one every 30 minutes. */
export const healthCheckLimiter = limiter("health", 6, MINUTE);

/** Requests with no valid session, per address. */
export const anonymousLimiter = limiter("anonymous", 30, MINUTE);
