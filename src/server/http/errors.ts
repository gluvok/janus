// Ported from the migration's lib/api/errors.ts: one `{ error }` envelope for every failure.

const INTERNAL_SERVER_ERROR = 500;

export const STALE_RECORD_MESSAGE =
  "This record was changed by someone else. Refresh and try again.";

/** A failure with a status; under 500 its message goes to the client as is. */
export class ServiceError extends Error {
  readonly status: number;

  constructor(message: string, status: number, options?: ErrorOptions) {
    super(message, options);
    this.name = "ServiceError";
    this.status = status;
  }
}

/** A known error under 500 answers `{ error }`; anything else is logged once and masked. */
export function toErrorResponse(err: unknown): Response {
  if (err instanceof ServiceError && err.status < INTERNAL_SERVER_ERROR) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  console.error("[API Error]", err);
  return Response.json({ error: "Internal Server Error" }, { status: INTERNAL_SERVER_ERROR });
}
