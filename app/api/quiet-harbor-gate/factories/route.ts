import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { newApiKey, sha256Hex } from "@/lib/auth";
import {
  handleAdminApiRoute,
  internalError,
  parseJson,
  PG_UNIQUE_VIOLATION,
  ServiceError,
} from "@/lib/api";
import {
  adminUsername,
  centerNames,
  type AdminFactory,
  createFactorySchema,
  type CreatedFactory,
} from "@/lib/schemas/onboarding";

/** The unique constraint on users.username, named by Postgres in a duplicate-key error. */
const USERNAME_CONSTRAINT = "users_username_key";

/** Every factory with its number of centers, for the panel's "Add centers" picker. */
export const GET = handleAdminApiRoute(async () => {
  const { data, error } = await supabase
    .from("factories")
    .select("id, name, centers(count)")
    .order("name");

  if (error) {
    internalError("[GET /api/quiet-harbor-gate/factories] list failed", error);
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
  const { name, centers: centerCount } = await parseJson(request, createFactorySchema);
  // A random password, shown once: one derived from the factory name could be guessed.
  const admin = {
    username: adminUsername(name),
    password: crypto.randomBytes(12).toString("base64url"),
  };

  // The factory's own systems send this key to /api/v1.
  const apiKey = newApiKey();
  const centers = centerNames(name, centerCount).map((centerName) => ({
    name: centerName,
    api_key: newApiKey(),
  }));

  // One database function inserts the factory, the admin and the centers in a single
  // transaction, so a failure leaves nothing half-made.
  const { data: factory, error } = await supabase.rpc("create_factory", {
    p_name: name,
    p_api_key_hash: sha256Hex(apiKey),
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
    internalError("[POST /api/quiet-harbor-gate/factories] create_factory failed", error);
  }

  const data: CreatedFactory = {
    factory,
    api_key: apiKey,
    admin,
    centers,
  };
  return NextResponse.json(
    { data, message: `Factory "${name}" created with ${centerCount} center(s).` },
    { status: StatusCodes.CREATED },
  );
});
