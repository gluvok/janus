import * as React from "react";

type Preview = { file: File; url: string };

/**
 * A preview URL per file, cached across updates so adding or removing one photo doesn't revoke
 * and re-decode unchanged previews. Strict Mode's unmount-and-remount revokes and clears the
 * cache on cleanup, then recreates live URLs when the effect runs again.
 */
export function useObjectUrls(files: File[]) {
  const [previews, setPreviews] = React.useState<Preview[]>([]);
  const cacheRef = React.useRef<Map<File, string>>(new Map());

  React.useEffect(() => {
    const cache = cacheRef.current;
    const currentFiles = new Set(files);
    for (const [file, url] of cache) {
      if (!currentFiles.has(file)) {
        URL.revokeObjectURL(url);
        cache.delete(file);
      }
    }
    const next = files.map((file) => {
      let url = cache.get(file);
      if (!url) {
        url = URL.createObjectURL(file);
        cache.set(file, url);
      }
      return { file, url };
    });
    // oxlint-disable-next-line react/set-state-in-effect -- object URLs are an external resource synced with `files`
    setPreviews(next);
  }, [files]);

  React.useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  return previews;
}
