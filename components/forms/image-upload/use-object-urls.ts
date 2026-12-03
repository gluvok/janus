import * as React from "react";

/** A preview URL for each file, revoked once the files change or the component unmounts. */
export function useObjectUrls(files: File[]) {
  const previews = React.useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files],
  );

  React.useEffect(() => {
    return () => previews.forEach((p) => URL.revokeObjectURL(p.url));
  }, [previews]);

  return previews;
}
