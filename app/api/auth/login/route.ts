import { NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import argon2 from "argon2";
import { supabase } from "@/lib/supabase";
import { loginSchema } from "@/app/users/types";
import { createSession, getSessionCookieOptions } from "@/lib/auth";
import { parseJsonBody, validationErrorResponse } from "@/lib/api-handler";

export async function POST(request: Request) {
  try {
    const validation = loginSchema.safeParse(await parseJsonBody(request));

    if (!validation.success) {
      return validationErrorResponse(validation.error);
    }

    const { username, password } = validation.data;

    const { data: user, error: userError } = await supabase
      .from("users")
      .select("id, username, password_hash, name, role, factory_id, created_at, updated_at")
      .eq("username", username)
      .is("deleted_at", null)
      .maybeSingle();

    if (userError) {
      console.error("[POST /api/auth/login] User query failed:", userError);
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: StatusCodes.INTERNAL_SERVER_ERROR },
      );
    }

    if (!user) {
      return NextResponse.json(
        { error: "Invalid username." },
        { status: StatusCodes.UNAUTHORIZED },
      );
    }

    const isValidPassword = await argon2.verify(user.password_hash, password);
    if (!isValidPassword) {
      return NextResponse.json(
        { error: "Invalid password." },
        { status: StatusCodes.UNAUTHORIZED },
      );
    }

    const { token, expiresAt } = await createSession(user.id);

    const { data: factory, error: factoryError } = await supabase
      .from("factories")
      .select("id, name, receipt_images_per_row, created_at, updated_at")
      .eq("id", user.factory_id)
      .maybeSingle();

    if (factoryError) {
      console.error("[POST /api/auth/login] Factory lookup failed:", factoryError);
      return NextResponse.json(
        { error: "Internal Server Error" },
        { status: StatusCodes.INTERNAL_SERVER_ERROR },
      );
    }

    if (!factory) {
      return NextResponse.json(
        { error: "Factory not found." },
        { status: StatusCodes.UNAUTHORIZED },
      );
    }

    const response = NextResponse.json(
      {
        data: {
          user: {
            id: user.id,
            username: user.username,
            name: user.name,
            role: user.role,
            factory_id: user.factory_id,
            created_at: user.created_at,
            updated_at: user.updated_at,
          },
          factory,
        },
        message: "Logged in successfully",
      },
      { status: StatusCodes.OK },
    );

    response.cookies.set({
      value: token,
      ...getSessionCookieOptions(expiresAt),
    });

    return response;
  } catch (err: unknown) {
    console.error("[POST /api/auth/login] Unexpected error:", err);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: StatusCodes.INTERNAL_SERVER_ERROR },
    );
  }
}
