export interface SeedContext {
  primaryFactoryId: number;
  secondaryFactoryId: number;
  userMap: Map<string, number>;
  primaryCenterIds: number[];
  secondaryCenterIds: number[];
}
