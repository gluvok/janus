import * as React from "react";

/** The element's content size, kept in step with it; `initial` stands in until it is measured. */
export function useElementSize<T extends HTMLElement>(initial: number) {
  const ref = React.useRef<T>(null);
  const [size, setSize] = React.useState({ width: initial, height: initial });

  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, ...size };
}
