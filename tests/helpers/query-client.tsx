import type { ReactElement, ReactNode } from "react";
import { render, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/** No retries, so a failure shows at once, and nothing is collected mid-test. */
export const newQueryClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });

const withClient = (client: QueryClient) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };

export const renderHookWithClient = <T,>(hook: () => T, client = newQueryClient()) =>
  renderHook(hook, { wrapper: withClient(client) });

export const renderWithClient = (ui: ReactElement, client = newQueryClient()) =>
  render(ui, { wrapper: withClient(client) });
