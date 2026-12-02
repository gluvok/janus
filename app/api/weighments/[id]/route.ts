import { NextResponse } from "next/server";
import {
  withAuth,
  withEntityScope,
  apiError,
  StatusCodes,
  forbiddenError,
  hasPermission,
} from "@/db/helpers";
import { ProjectSlug, PermissionKey } from "@/lib/constants/enums";
import { ApiErrorMessage } from "@/lib/constants/messages";
import { formatWeighmentRecord, deleteWeighments } from "@/lib/services/weighments";

export const GET = withAuth<{ id: string }>(async (_req, user, client, ctx) => {
  if (!hasPermission(user, ProjectSlug.WEIGHMENTS, PermissionKey.READ)) return forbiddenError();
  const { id } = await ctx.params;
  const weighmentId = Number(id);

  const { data: row, error } = await client
    .from("weighments")
    .select(
      `*, in_entry:entries!in_entry_id!inner(id, weight, images, created_at, center_id, created_by, vehicle_number, detected_vehicle_number, status, auto_approved, centers(name), users:users!created_by(name)), out_entry:entries!out_entry_id(id, weight, images, created_at, center_id, created_by, vehicle_number, detected_vehicle_number, status, auto_approved, centers(name), users:users!created_by(name))`,
    )
    .eq("id", weighmentId)
    .eq("in_entry.factory_id", user.factory_id!)
    .is("deleted_at", null)
    .maybeSingle();

  if (error || !row) {
    return apiError(ApiErrorMessage.WEIGHMENT_NOT_FOUND, StatusCodes.NOT_FOUND);
  }

  const formatted = formatWeighmentRecord(row);

  return NextResponse.json({ data: formatted });
});

export const DELETE = withAuth(
  withEntityScope(async (_req, user, client, _ctx, { entityId, factoryId }) => {
    if (!hasPermission(user, ProjectSlug.WEIGHMENTS, PermissionKey.DELETE)) return forbiddenError();

    const { deletedIds } = await deleteWeighments(client, factoryId, [entityId]);

    if (deletedIds.length === 0) {
      return apiError(ApiErrorMessage.WEIGHMENT_NOT_FOUND, StatusCodes.NOT_FOUND);
    }

    return NextResponse.json({ success: true, id: entityId });
  }),
);
