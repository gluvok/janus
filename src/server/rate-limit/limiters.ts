const MINUTE_MS = 60_000;
const FIFTEEN_MINUTES_MS = 15 * MINUTE_MS;

/** Table reads (search, filters, paging, refresh); each table counts on its own. */
const TABLE_READ = { points: 30, windowMs: MINUTE_MS };

// Names, points and windows copied from the migration's lib/rate-limit/limiters.ts.
// Failure limiters keep the window as their block: a sliding log refuses until hits age out.
export const LIMITERS = {
  /** Wrong usernames or passwords for one username from one address. */
  login_fail: { points: 5, windowMs: FIFTEEN_MINUTES_MS },
  /** Every login attempt from one address, right or wrong. */
  login_ip: { points: 30, windowMs: FIFTEEN_MINUTES_MS },
  /** Its own budget, so signing out never uses up the attempts left for signing in. */
  logout_ip: { points: 30, windowMs: FIFTEEN_MINUTES_MS },

  /** Readings posted by one center's weighbridge; the device waits and retries on a 429. */
  device: { points: 20, windowMs: MINUTE_MS },
  /** Wrong x-api-key values from one address, before any center is known. */
  device_key_fail: { points: 10, windowMs: FIFTEEN_MINUTES_MS },

  /** Reads by one factory's own systems through /api/v1, across entries and weighments. */
  factory_api: { points: 60, windowMs: MINUTE_MS },
  /**
   * Wrong factory x-api-key values from one address. Kept apart from the device counter, so a
   * misconfigured factory system can't lock out the weighbridges on the same network.
   */
  factory_key_fail: { points: 10, windowMs: FIFTEEN_MINUTES_MS },

  /** Every request to the onboarding panel's API from one address, right password or wrong. */
  admin_panel: { points: 5, windowMs: MINUTE_MS },
  /** Wrong passwords for the onboarding panel from one address. */
  admin_password_fail: { points: 5, windowMs: FIFTEEN_MINUTES_MS },

  /** Typed in by staff, with photos. */
  manual_entry_create: { points: 5, windowMs: MINUTE_MS },
  manual_weighment_create: { points: 5, windowMs: MINUTE_MS },
  /** Voids across entries and weighments, both modes. */
  void: { points: 5, windowMs: MINUTE_MS },
  /** Plate corrections on automatic entries and weighments. */
  plate_correction: { points: 5, windowMs: MINUTE_MS },

  center_update: { points: 5, windowMs: MINUTE_MS },
  factory_update: { points: 5, windowMs: 10 * MINUTE_MS },
  /** Adding, editing and removing users. */
  user_write: { points: 10, windowMs: MINUTE_MS },
  /** The account dialog's save. */
  account_update: { points: 5, windowMs: FIFTEEN_MINUTES_MS },
  /** Wrong current passwords in the account dialog. */
  account_password_fail: { points: 5, windowMs: FIFTEEN_MINUTES_MS },
  /** Support messages. */
  support: { points: 5, windowMs: 60 * MINUTE_MS },

  read_entries_automatic: TABLE_READ,
  read_entries_manual: TABLE_READ,
  read_weighments_automatic: TABLE_READ,
  read_weighments_manual: TABLE_READ,
  read_changes_automatic: TABLE_READ,
  read_changes_manual: TABLE_READ,
  read_centers: TABLE_READ,
  read_users: TABLE_READ,
  /** The homepage activity summary: a load or date change every 6 seconds. */
  read_dashboard: { points: 10, windowMs: MINUTE_MS },
  /** The signed-in user's own record and factory settings. */
  read_account: { points: 30, windowMs: MINUTE_MS },
  read_factory: { points: 10, windowMs: MINUTE_MS },

  /** Health checks, per address: the keep-warm cron sends one every 30 minutes. */
  health: { points: 6, windowMs: MINUTE_MS },
  /** Signed-out requests from one address, so nobody can hammer the session lookup. */
  anonymous: { points: 30, windowMs: MINUTE_MS },
} as const;

export type LimiterName = keyof typeof LIMITERS;
