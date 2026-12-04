import * as React from "react";

type Preview = { file: File; url: string };

/**
 * A preview URL for each file, revoked once the files change or the component unmounts.
 * URLs are created in the effect (not a memo) so Strict Mode's cleanup-then-rerun gets fresh ones.
 */
export function useObjectUrls(files: File[]) {
  const [previews, setPreviews] = React.useState<Preview[]>([]);

  React.useEffect(() => {
    const next = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    // oxlint-disable-next-line react/set-state-in-effect -- object URLs are an external resource created and revoked with the effect
    setPreviews(next);
    return () => next.forEach((p) => URL.revokeObjectURL(p.url));
  }, [files]);

  return previews;
}
