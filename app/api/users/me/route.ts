import { NextResponse } from "next/server";
import {
  handleApiRoute,
  parseJsonBody,
  validationErrorResponse,
  type ApiContext,
} from "@/lib/api-handler";
import { updateUserAccount } from "@/app/api/users/service";
import { updateMeSchema } from "@/app/users/types";

export const GET = handleApiRoute(async (_request: Request, context: ApiContext) => {
  return NextResponse.json({
    data: {
      user: context.user,
      factory: context.factory,
    },
  });
});

export const PATCH = handleApiRoute(async (request: Request, context: ApiContext) => {
  const validation = updateMeSchema.safeParse(await parseJsonBody(request));

  if (!validation.success) {
    return validationErrorResponse(validation.error);
  }

  const { name, username, password } = validation.data;
  const updated = await updateUserAccount(
    {
      id: context.user.id,
      name,
      username,
      role: context.user.role,
      ...(password && password.trim() ? { password: password.trim() } : {}),
    },
    context.factory.id,
  );

  return NextResponse.json({
    data: updated,
    message: "Account profile updated successfully.",
  });
});
