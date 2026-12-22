import "server-only";
import { ServiceError } from "@/lib/api/errors";

/** A rejected credential. Kept apart from ServiceError so key checks can count only these. */
export class AuthError extends ServiceError {
  override name = "AuthError";
}
