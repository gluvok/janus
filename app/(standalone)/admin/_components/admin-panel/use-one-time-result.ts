import { useState } from "react";

/** A result holding API keys that can't be fetched again, and whether they were downloaded. */
export function useOneTimeResult<T>() {
  const [state, setState] = useState<{ result: T; isDownloaded: boolean } | null>(null);
  return {
    result: state?.result ?? null,
    isUnsaved: state !== null && !state.isDownloaded,
    show: (result: T) => setState({ result, isDownloaded: false }),
    markDownloaded: () => setState((current) => current && { ...current, isDownloaded: true }),
    clear: () => setState(null),
  };
}
