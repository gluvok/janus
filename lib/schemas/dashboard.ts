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
