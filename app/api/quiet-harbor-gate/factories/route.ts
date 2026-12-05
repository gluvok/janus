import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { sha256Hex } from "@/lib/auth";
import {
  PG_UNIQUE_VIOLATION,
  ServiceError,
  handleAdminApiRoute,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/api";
import {
  adminUsername,
  centerNames,
  createFactorySchema,
  type CreatedFactory,
} from "@/lib/schemas/onboarding";

/** The unique constraint on users.username, named by Postgres in a duplicate-key error. */
const USERNAME_CONSTRAINT = "users_username_key";

function newApiKey(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Onboards a factory: the factory, its first admin user and its centers. Only the SHA-256
 * digest of each center API key is stored, so the raw keys in this response can't be read again.
 */
export const POST = handleAdminApiRoute(async (request: Request) => {
  const validation = createFactorySchema.safeParse(await parseJsonBody(request));
  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { name, centers: centerCount } = validation.data;
  // A random password, shown once: one derived from the factory name could be guessed.
  const admin = {
    username: adminUsername(name),
    password: crypto.randomBytes(12).toString("base64url"),
  };

  const centers = centerNames(name, centerCount).map((centerName) => ({
    name: centerName,
    api_key: newApiKey(),
  }));

  // One database function inserts the factory, the admin and the centers in a single
  // transaction, so a failure leaves nothing half-made.
  const { data: factory, error } = await supabase.rpc("create_factory", {
    p_name: name,
    // The column is required and unique, but no route authenticates with a factory key.
    p_api_key_hash: sha256Hex(newApiKey()),
    p_admin_username: admin.username,
    p_admin_name: `Admin ${name}`,
    p_admin_password_hash: await argon2.hash(admin.password),
    p_centers: centers.map((center) => ({
      name: center.name,
      api_key_hash: sha256Hex(center.api_key),
    })),
  });

  if (error) {
    if (error.code === PG_UNIQUE_VIOLATION && error.message.includes(USERNAME_CONSTRAINT)) {
      throw new ServiceError(
        `The username "${admin.username}" is already taken. Use a different factory name.`,
        StatusCodes.CONFLICT,
      );
    }
    console.error("[POST /api/quiet-harbor-gate/factories] create_factory failed:", error);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  const data: CreatedFactory = {
    factory,
    admin,
    centers,
  };
  return NextResponse.json(
    { data, message: `Factory "${name}" created with ${centerCount} center(s).` },
    { status: StatusCodes.CREATED },
  );
});
