/**
 * Tenant-isolated automatic and manual scale entries. Ids are assigned here, in insert
 * order, so weighments and changelogs can point at them without reading anything back.
 */

import { uuidv7At } from "../crypto.ts";
import { SAMPLE_PLATES, daysAgo, requireUserId } from "./constants.ts";
import { type PhotoTarget, buildStoragePath } from "./photos.ts";
import type { AutomaticEntryRow, ManualEntryRow, SeedContext } from "./types.ts";

export interface EntryGroup<T> {
  pairedInEntries: T[];
  pairedOutEntries: T[];
  standaloneEntries: T[];
}

export interface SeededEntries {
  automatic: EntryGroup<AutomaticEntryRow>;
  manual: EntryGroup<ManualEntryRow>;
  photoTargets: PhotoTarget[];
}

type Role = "pairedIn" | "pairedOut" | "standalone";

interface EntrySpec {
  centerId: number;
  creatorId?: string;
  vehicleNumber: string;
  weight: number;
  images: string[];
  createdAt: string;
  role: Role;
}

function pairOutWeight(inWeight: number, index: number, deltaIn: number, deltaOut: number): number {
  const scenario = index % 3;
  if (scenario === 0) return inWeight - deltaIn;
  if (scenario === 1) return inWeight + deltaOut;
  // Equal weights: the weighment and both entries are created void.
  return inWeight;
}

function group<T>(specs: EntrySpec[], rows: T[]): EntryGroup<T> {
  const pick = (role: Role) => rows.filter((_, i) => specs[i].role === role);
  return {
    pairedInEntries: pick("pairedIn"),
    pairedOutEntries: pick("pairedOut"),
    standaloneEntries: pick("standalone"),
  };
}

export function buildEntries(ctx: SeedContext): SeededEntries {
  const { primaryFactoryId, secondaryFactoryId, userIds, primaryCenterIds, secondaryCenterIds } =
    ctx;

  const photoTargets: PhotoTarget[] = [];
  let globalEntryIndex = 0;
  const nextPhotos = (factoryId: number, direction: "in" | "out", plate: string): string[] => {
    const entryIndex = globalEntryIndex++;
    return Array.from({ length: 2 }, (_, photoIndex) => {
      const target = { factoryId, entryIndex, direction, photoIndex, plate };
      photoTargets.push(target);
      return buildStoragePath(target);
    });
  };

  const autoSpecs: EntrySpec[] = [];
  const manualSpecs: EntrySpec[] = [];

  function addPairedAndStandalone(opts: {
    specs: EntrySpec[];
    factoryId: number;
    centerIds: number[];
    pairedCount: number;
    standaloneCount: number;
    plateOffset: number;
    baseInWeight: number;
    inCreatorId?: string;
    outCreatorId?: string;
  }) {
    for (let i = 0; i < opts.pairedCount; i++) {
      const plate = SAMPLE_PLATES[(i + opts.plateOffset) % SAMPLE_PLATES.length];
      const inTime = daysAgo(Math.floor(i / 3), (i % 24) * 20);
      const outTime = daysAgo(Math.floor(i / 3), (i % 24) * 20 - 45);
      const inWeight = opts.baseInWeight + ((i * 370) % 15000);
      const outWeight = pairOutWeight(
        inWeight,
        i,
        10000 + ((i * 150) % 3000),
        9500 + ((i * 200) % 4000),
      );

      opts.specs.push(
        {
          centerId: opts.centerIds[i % opts.centerIds.length],
          creatorId: opts.inCreatorId,
          vehicleNumber: plate,
          weight: inWeight,
          images: nextPhotos(opts.factoryId, "in", plate),
          createdAt: inTime,
          role: "pairedIn",
        },
        {
          centerId: opts.centerIds[(i + 1) % opts.centerIds.length],
          creatorId: opts.outCreatorId,
          vehicleNumber: plate,
          weight: outWeight,
          images: nextPhotos(opts.factoryId, "out", plate),
          createdAt: outTime,
          role: "pairedOut",
        },
      );
    }

    for (let s = 0; s < opts.standaloneCount; s++) {
      const plate = SAMPLE_PLATES[(s + opts.plateOffset + 5) % SAMPLE_PLATES.length];
      opts.specs.push({
        centerId: opts.centerIds[s % opts.centerIds.length],
        creatorId: opts.inCreatorId,
        vehicleNumber: plate,
        weight: 20000 + ((s * 410) % 10000),
        images: nextPhotos(opts.factoryId, "in", plate),
        createdAt: daysAgo(s, s * 30 + 10),
        role: "standalone",
      });
    }
  }

  // Automatic entries: Factory 1 (20 paired + 6 standalone) and Factory 2 (10 paired + 4 standalone)
  addPairedAndStandalone({
    specs: autoSpecs,
    factoryId: primaryFactoryId,
    centerIds: primaryCenterIds,
    pairedCount: 20,
    standaloneCount: 6,
    plateOffset: 0,
    baseInWeight: 25000,
  });
  addPairedAndStandalone({
    specs: autoSpecs,
    factoryId: secondaryFactoryId,
    centerIds: secondaryCenterIds,
    pairedCount: 10,
    standaloneCount: 4,
    plateOffset: 4,
    baseInWeight: 22000,
  });

  // Manual entries: Factory 1 (15 paired + 5 standalone) and Factory 2 (10 paired + 4 standalone)
  const operatorApexId = requireUserId(userIds, "operatorApex1");
  addPairedAndStandalone({
    specs: manualSpecs,
    factoryId: primaryFactoryId,
    centerIds: primaryCenterIds,
    pairedCount: 15,
    standaloneCount: 5,
    plateOffset: 2,
    baseInWeight: 26000,
    inCreatorId: requireUserId(userIds, "operator1"),
    outCreatorId: requireUserId(userIds, "operator2"),
  });
  addPairedAndStandalone({
    specs: manualSpecs,
    factoryId: secondaryFactoryId,
    centerIds: secondaryCenterIds,
    pairedCount: 10,
    standaloneCount: 4,
    plateOffset: 6,
    baseInWeight: 23000,
    inCreatorId: operatorApexId,
    outCreatorId: operatorApexId,
  });

  // Pairing sets each entry's final type; buildWeighments voids equal-weight pairs.
  const typeFor = (role: Role) => (role === "pairedOut" ? "out" : "in");

  const automaticRows: AutomaticEntryRow[] = autoSpecs.map((spec, i) => ({
    id: i + 1,
    centerId: spec.centerId,
    vehicleNumber: spec.vehicleNumber,
    weight: spec.weight,
    type: typeFor(spec.role),
    images: spec.images,
    idempotencyKey: uuidv7At(spec.createdAt),
    createdAt: spec.createdAt,
    updatedAt: spec.createdAt,
  }));

  const manualRows: ManualEntryRow[] = manualSpecs.map((spec, i) => ({
    id: i + 1,
    centerId: spec.centerId,
    creatorId: spec.creatorId!,
    vehicleNumber: spec.vehicleNumber,
    weight: spec.weight,
    type: typeFor(spec.role),
    images: spec.images,
    createdAt: spec.createdAt,
    updatedAt: spec.createdAt,
  }));

  return {
    automatic: group(autoSpecs, automaticRows),
    manual: group(manualSpecs, manualRows),
    photoTargets,
  };
}
