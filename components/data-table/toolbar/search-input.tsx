"use client";

import { useRef } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { CommandShortcutKbd } from "@/components/layout/command-shortcut";

interface DataTableSearchInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

export function DataTableSearchInput({
  id,
  value,
  onChange,
  placeholder,
}: DataTableSearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="relative w-full">
      <HugeiconsIcon
        icon={Search01Icon}
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id={id}
        name="search"
        ref={inputRef}
        aria-label={placeholder}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-8 w-full pl-8 text-sm text-ellipsis sm:text-xs",
          value ? "pr-8" : "pr-2.5 md:pr-14",
        )}
      />
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => {
            onChange("");
            // The focused button goes with the text.
            inputRef.current?.focus();
          }}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label="Clear search"
        >
          <HugeiconsIcon icon={Cancel01Icon} className="size-3" aria-hidden="true" />
        </Button>
      ) : (
        <CommandShortcutKbd className="absolute right-1.5 top-1/2 -translate-y-1/2" />
      )}
    </div>
  );
}
