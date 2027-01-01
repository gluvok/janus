import { useState } from "react";

export interface RetainedDialog<T> {
  value: T | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  show: (value: T) => void;
}

/**
 * A dialog and its subject. The subject is kept after the dialog closes, so its text doesn't
 * blank during the exit animation; it is null only until the dialog first opens. A dialog about
 * nothing in particular is a `useRetainedDialog<true>()`, opened with `show(true)`.
 */
export function useRetainedDialog<T>(): RetainedDialog<T> {
  const [value, setValue] = useState<T | null>(null);
  const [open, setOpen] = useState(false);
  return {
    value,
    open,
    setOpen,
    show: (next: T) => {
      setValue(next);
      setOpen(true);
    },
  };
}
