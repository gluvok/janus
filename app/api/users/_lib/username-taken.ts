import { StatusCodes } from "http-status-codes";
import { PG_UNIQUE_VIOLATION, ServiceError } from "@/lib/api/errors";

/** The UNIQUE constraint on users.username is the check, so a race can't create a duplicate. */
export function throwIfUsernameTaken(error: { code: string }, username: string): void {
  if (error.code === PG_UNIQUE_VIOLATION) {
    throw new ServiceError(`Username "${username}" is already taken.`, StatusCodes.CONFLICT);
  }
}
