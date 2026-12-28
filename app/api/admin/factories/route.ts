import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { newApiKey, newCenterKeys, sha256Hex } from "@/lib/auth";
import { handleAdminApiRoute } from "@/lib/api/admin-route-handler";
import { internalError, PG_UNIQUE_VIOLATION, ServiceError } from "@/lib/api/errors";
import { parseJson } from "@/lib/api/request";
import { countOf } from "@/lib/count-of";
import {
  adminUsername,
  centerNames,
  type AdminFactory,
  createFactorySchema,
  type CreatedFactory,
} from "@/lib/schemas/onboarding";

/** The unique constraint on users.username, named by Postgres in a duplicate-key error. */
const USERNAME_CONSTRAINT = "users_username_key";
const EMAIL_UNIQUE_INDEX = "idx_factories_email_unique";

/** Every factory with its number of centers, for the panel's "Add centers" picker. */
export const GET = handleAdminApiRoute(async () => {
  const { data, error } = await supabase
    .from("factories")
    .select("id, name, centers(count)")
    .order("name");

  if (error) {
    internalError("[GET /api/admin/factories] list failed", error);
  }

  const factories: AdminFactory[] = data.map(({ id, name, centers }) => ({
    id,
    name,
    center_count: centers[0]?.count ?? 0,
  }));
  return NextResponse.json({ data: factories });
});

/**
 * Onboards a factory: the factory, its first admin user and its centers. Only the SHA-256
 * digest of each API key (the factory's and each center's) is stored, so the raw keys in this
 * response can't be read again.
 */
export const POST = handleAdminApiRoute(async (request: Request) => {
  const { name, email, centers: centerCount } = await parseJson(request, createFactorySchema);
  // A random password, shown once: one derived from the factory name could be guessed.
  const admin = {
    username: adminUsername(name),
    password: crypto.randomBytes(12).toString("base64url"),
  };

  // The factory's own systems send this key to /api/v1.
  const apiKey = newApiKey();
  const centers = newCenterKeys(centerNames(name, centerCount));

  // One database function inserts the factory, the admin and the centers in a single
  // transaction, so a failure leaves nothing half-made.
  const { data: factory, error } = await supabase.rpc("create_factory", {
    p_name: name,
    p_email: email || null,
    p_api_key_hash: sha256Hex(apiKey),
    p_admin_username: admin.username,
    p_admin_name: `Admin ${name}`,
    p_admin_password_hash: await argon2.hash(admin.password),
    p_centers: centers.rows,
  });

  if (error) {
    if (error.code === PG_UNIQUE_VIOLATION && error.message.includes(USERNAME_CONSTRAINT)) {
      throw new ServiceError(
        `The username "${admin.username}" is already taken. Use a different factory name.`,
        StatusCodes.CONFLICT,
      );
    }
    if (error.code === PG_UNIQUE_VIOLATION && error.message.includes(EMAIL_UNIQUE_INDEX)) {
      throw new ServiceError(
        "That email address is already used by another factory.",
        StatusCodes.CONFLICT,
      );
    }
    internalError("[POST /api/admin/factories] create_factory failed", error);
  }

  const data: CreatedFactory = {
    factory,
    api_key: apiKey,
    admin,
    centers: centers.plain,
  };
  return NextResponse.json(
    { data, message: `Factory "${name}" created with ${countOf(centerCount, "center")}.` },
    { status: StatusCodes.CREATED },
  );
});
