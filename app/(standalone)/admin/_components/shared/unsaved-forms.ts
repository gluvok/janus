import { createContext, useContext, useEffect, useId } from "react";

/** Told whenever a document form starts or stops holding typed values. */
export const ReportUnsavedContext = createContext<(formId: string, isUnsaved: boolean) => void>(
  () => {},
);

/**
 * Reports whether the form holds typed values. Returns a function that reports them gone, for a
 * form that unmounts once it is saved or cancelled.
 */
export function useReportUnsaved(isUnsaved: boolean) {
  const formId = useId();
  const report = useContext(ReportUnsavedContext);
  // Nothing is reported on cleanup: Activity also runs it when a form is only hidden, and a
  // hidden form still holds what was typed.
  useEffect(() => report(formId, isUnsaved), [report, formId, isUnsaved]);
  return () => report(formId, false);
}
