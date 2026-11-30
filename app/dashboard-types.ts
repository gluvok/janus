/** Activity totals for one capture mode over the selected days. Void records are excluded. */
export interface ModeStats {
  inEntries: number;
  outEntries: number;
  /** Weighments where the vehicle arrived heavier (material came in). */
  inbound: number;
  /** Weighments where the vehicle left heavier (material went out). */
  outbound: number;
  /** Sum of net weight across non-void weighments, in kg. */
  net: number;
}

export interface DashboardStats {
  automatic: ModeStats;
  manual: ModeStats;
}
