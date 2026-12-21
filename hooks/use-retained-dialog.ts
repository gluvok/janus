import { useState } from "react";

/**
 * A dialog and its subject. The subject is kept after the dialog closes, so its text doesn't
 * blank during the exit animation; it is null only until the dialog first opens.
 */
export function useRetainedDialog<T>() {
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
