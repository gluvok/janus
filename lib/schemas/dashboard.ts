import * as z from "zod";

/** Activity totals for one capture mode over the selected days. Void records are excluded. */
const modeStatsSchema = z.object({
  inEntries: z.number(),
  outEntries: z.number(),
  /** Weighments where the vehicle arrived heavier (material came in). */
  inbound: z.number(),
  /** Weighments where the vehicle left heavier (material went out). */
  outbound: z.number(),
  /** Net weight in kg carried by the inbound weighments. */
  inboundNet: z.number(),
  /** Net weight in kg carried by the outbound weighments. */
  outboundNet: z.number(),
});
export type ModeStats = z.infer<typeof modeStatsSchema>;

/** What get_dashboard_stats returns. */
export const dashboardStatsSchema = z.object({
  automatic: modeStatsSchema,
  manual: modeStatsSchema,
});
export type DashboardStats = z.infer<typeof dashboardStatsSchema>;
