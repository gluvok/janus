import { useIsMutating, useMutation } from "@tanstack/react-query";
import { adminPost } from "./admin-api";

const ADMIN_CREATE_KEY = ["admin-create"];

/** Creates something whose API keys the server sends back only once. */
export function useAdminCreate<Input, Created>(path: string, password: string) {
  const { mutateAsync } = useMutation({
    mutationKey: ADMIN_CREATE_KEY,
    mutationFn: async (input: Input) => {
      const res = await adminPost<{ data: Created; message: string }>(path, input, password);
      return res.data;
    },
    networkMode: "always",
    // The answer holds raw API keys, so it must not outlive the screen that shows them.
    gcTime: 0,
  });
  return mutateAsync;
}

/** True while keys are on their way: locking then would lose them. */
export const useIsAdminCreating = () => useIsMutating({ mutationKey: ADMIN_CREATE_KEY }) > 0;
