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
import { ADMIN_ROLE } from "@/lib/schemas/users";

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

  const { data: factory, error: factoryError } = await supabase
    .from("factories")
    // The column is required and unique, but no route authenticates with a factory key.
    .insert({ name, api_key_hash: sha256Hex(newApiKey()) })
    .select("id, name")
    .single();

  if (factoryError || !factory) {
    console.error("[POST /api/quiet-harbor-gate/factories] Factory insert failed:", factoryError);
    throw new ServiceError("Internal Server Error", StatusCodes.INTERNAL_SERVER_ERROR);
  }

  const centers = centerNames(name, centerCount).map((centerName) => ({
    name: centerName,
    api_key: newApiKey(),
  }));

  const { error: userError } = await supabase.from("users").insert({
    username: admin.username,
    name: `Admin ${name}`,
    role: ADMIN_ROLE,
    password_hash: await argon2.hash(admin.password),
    factory_id: factory.id,
  });
  const { error: centersError } = userError
    ? { error: null }
    : await supabase.from("centers").insert(
        centers.map((center) => ({
          name: center.name,
          factory_id: factory.id,
          api_key_hash: sha256Hex(center.api_key),
        })),
      );

  const error = userError ?? centersError;
  if (error) {
    // The three inserts are separate statements, so a half-made factory is removed by hand.
    await supabase.from("centers").delete().eq("factory_id", factory.id);
    await supabase.from("users").delete().eq("factory_id", factory.id);
    await supabase.from("factories").delete().eq("id", factory.id);

    if (userError?.code === PG_UNIQUE_VIOLATION) {
      throw new ServiceError(
        `The username "${admin.username}" is already taken. Use a different factory name.`,
        StatusCodes.CONFLICT,
      );
    }
    console.error("[POST /api/quiet-harbor-gate/factories] Insert failed:", error);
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
