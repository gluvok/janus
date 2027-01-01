import "server-only";
import { StatusCodes } from "http-status-codes";
import { ServiceError } from "@/lib/api/errors";

/** A rejected credential, always a 401. Kept apart from ServiceError so key checks can count only these. */
export class AuthError extends ServiceError {
  override name = "AuthError";

  constructor(message: string) {
    super(message, StatusCodes.UNAUTHORIZED);
  }
}
