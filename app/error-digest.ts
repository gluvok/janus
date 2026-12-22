import { useEffect } from "react";

// Depends on React alone, so global-error can use it when the root layout itself has failed.

/** Server errors carry a digest that matches the server log; client errors may not be Errors. */
export function errorDigest(error: unknown): string | undefined {
  return error instanceof Error && "digest" in error && typeof error.digest === "string"
    ? error.digest
    : undefined;
}

export function useLogError(error: unknown): void {
  useEffect(() => {
    console.error(error);
  }, [error]);
}
