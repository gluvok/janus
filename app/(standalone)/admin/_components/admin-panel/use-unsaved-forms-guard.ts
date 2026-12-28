import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Tracks whether any admin form holds typed values and blocks tab close/reload while either
 * a form is dirty, one-time API keys haven't been downloaded, or a creation request is in flight.
 */
export function useUnsavedFormsGuard({
  hasUnsavedKeys,
  isCreating,
}: {
  hasUnsavedKeys: boolean;
  isCreating: boolean;
}) {
  const unsavedForms = useRef(new Set<string>());
  const [hasUnsavedForms, setHasUnsavedForms] = useState(false);

  const reportUnsaved = useCallback((formId: string, isUnsaved: boolean) => {
    const forms = unsavedForms.current;
    if (isUnsaved) forms.add(formId);
    else forms.delete(formId);
    const next = forms.size > 0;
    setHasUnsavedForms((prev) => (prev === next ? prev : next));
  }, []);

  const mustStay = hasUnsavedKeys || isCreating || hasUnsavedForms;
  useEffect(() => {
    if (!mustStay) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [mustStay]);

  return { reportUnsaved, hasUnsavedForms };
}
