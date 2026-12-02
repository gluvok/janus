/**
 * @file lib/store/entities-cache.ts
 * @description State mutation helpers for updating cached entities (centers, users).
 */

import { ProjectSlug } from "@/lib/constants/enums";

export interface IdNamePair {
  id: number;
  name: string;
}

export interface CacheCollections {
  centers: (IdNamePair & { auto_approve?: boolean })[];
  users: IdNamePair[];
}

export function applyAddEntity(
  state: CacheCollections,
  slug: ProjectSlug,
  created: Record<string, unknown>,
  fallback: Record<string, unknown>,
): Partial<CacheCollections> {
  const createdId = Number(created?.id || fallback.id);
  if (!createdId) return {};
  const name = String(created.name || fallback.name || "");

  switch (slug) {
    case ProjectSlug.CENTERS:
      return {
        centers: [
          ...state.centers.filter((c) => c.id !== createdId),
          { id: createdId, name, auto_approve: Boolean(created.auto_approve) },
        ],
      };
    case ProjectSlug.USERS:
      return {
        users: [...state.users.filter((u) => u.id !== createdId), { id: createdId, name }],
      };
    default:
      return {};
  }
}

export function applyUpdateEntity(
  state: CacheCollections,
  slug: ProjectSlug,
  targetId: number,
  updated: Record<string, unknown>,
  fields: Record<string, unknown>,
): Partial<CacheCollections> {
  const name = String(updated.name || fields.name || "");

  switch (slug) {
    case ProjectSlug.CENTERS:
      return {
        centers: state.centers.map((c) =>
          c.id === targetId
            ? {
                id: targetId,
                name,
                auto_approve:
                  updated.auto_approve !== undefined
                    ? Boolean(updated.auto_approve)
                    : c.auto_approve,
              }
            : c,
        ),
      };
    case ProjectSlug.USERS:
      return {
        users: state.users.map((u) => (u.id === targetId ? { id: targetId, name } : u)),
      };
    default:
      return {};
  }
}

export function applyDeleteEntities(
  state: CacheCollections,
  slug: ProjectSlug,
  idsToRemove: number[],
): Partial<CacheCollections> {
  const idSet = new Set(idsToRemove);

  switch (slug) {
    case ProjectSlug.CENTERS:
      return { centers: state.centers.filter((c) => !idSet.has(c.id)) };
    case ProjectSlug.USERS:
      return { users: state.users.filter((u) => !idSet.has(u.id)) };
    default:
      return {};
  }
}
