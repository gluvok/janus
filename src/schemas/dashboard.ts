// Dashboard stats shape and query, ported from the migration (lib/schemas/dashboard.ts and
// app/api/dashboard/route.ts:10-18).
import * as z from "zod";

/** Activity totals for one capture mode over the selected days. Void records are excluded. */
export interface ModeStats {
  inEntries: number;
  outEntries: number;
  /** Weighments where the vehicle arrived heavier (material came in). */
  inbound: number;
  /** Weighments where the vehicle left heavier (material went out). */
  outbound: number;
  /** Net weight in kg carried by the inbound weighments. */
  inboundNet: number;
  /** Net weight in kg carried by the outbound weighments. */
  outboundNet: number;
}

export interface DashboardStats {
  automatic: ModeStats;
  manual: ModeStats;
  /** Both modes added together by the database. */
  totals: {
    entries: number;
    weighments: number;
    /** Net weight in kg across every weighment counted. */
    net: number;
  };
}

// The browser sends exact instants (start of the first day, end of the last day in its own
// time zone), so "today" means the viewer's today rather than the server's.
export const statsQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true, error: "Invalid start of range." }),
    to: z.iso.datetime({ offset: true, error: "Invalid end of range." }),
  })
  .refine((v) => new Date(v.from) <= new Date(v.to), {
    error: "Start of range must be before the end.",
    path: ["to"],
  });

export type StatsQuery = z.infer<typeof statsQuerySchema>;
