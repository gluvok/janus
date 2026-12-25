import { NextResponse } from "next/server";
import { vi } from "vitest";
import { SESSION_COOKIE_NAME, startSession } from "../../lib/auth/index.ts";
import { supabase } from "../../lib/supabase.ts";

/**
 * A correctly signed session token from startSession, and the digest it stored. Needs a mocked
 * supabase and a stubbed SUPABASE_SECRET_KEY. Looking it up answers whatever the test's mock says.
 */
export async function issueSessionToken(): Promise<{ token: string; storedHash: string }> {
  const insert = vi.fn(async (_row: { token_hash: string }) => ({ error: null }));
  vi.spyOn(supabase, "from").mockReturnValueOnce({ insert } as never);

  const response = new NextResponse();
  await startSession(response, 1);
  return {
    token: response.cookies.get(SESSION_COOKIE_NAME)!.value,
    storedHash: insert.mock.calls[0][0].token_hash,
  };
}
