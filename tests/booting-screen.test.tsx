// @vitest-environment jsdom
import { render, waitFor } from "@testing-library/react";
import { AxiosHeaders } from "axios";
import { expect, test, vi } from "vitest";
import { BootingScreen } from "@/components/app-shell/booting-screen";
import { toast } from "@/components/ui/toast";
import { http } from "@/lib/http";
import { useUserStore } from "@/stores/use-user-store";
import { setSession } from "@/stores/session";
import { apiError } from "./helpers/api-error.ts";
import { sampleFactory, sampleUser } from "./validation/fixtures.ts";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => {
  const router = { replace };
  return { useRouter: () => router };
});

const session = { user: sampleUser, factory: sampleFactory };
const requestsAtOnce = () =>
  Promise.allSettled(
    ["/api/entries/manual", "/api/centers", "/api/users"].map((url) =>
      http.get(url, {
        adapter: () => Promise.reject(apiError({ error: "Unauthorized" }, 401)),
        headers: new AxiosHeaders(),
      }),
    ),
  );

test("requests that find the session expired together report it once, and again after a new sign-in", async () => {
  const add = vi.spyOn(toast, "add").mockReturnValue("");
  render(
    <BootingScreen initialSession={session} sidebarOpen>
      page
    </BootingScreen>,
  );
  await waitFor(() => expect(useUserStore.getState().user).not.toBeNull());

  await requestsAtOnce();
  expect(add).toHaveBeenCalledTimes(1);
  expect(replace).toHaveBeenCalledTimes(1);

  setSession(session);
  await requestsAtOnce();
  expect(add).toHaveBeenCalledTimes(2);
});
