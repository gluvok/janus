"use client";

import * as React from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, ImageAdd01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { compressImage } from "@/lib/compress-image";
import { MAX_IMAGES_PER_READING } from "@/lib/validation/images";

export interface ImageUploadFieldProps {
  id: string;
  label: string;
  value: File[];
  onChange: (files: File[]) => void;
  error?: string;
  disabled?: boolean;
}

/**
 * Picks photos, compresses them client-side into memory, and previews them in a carousel.
 * Files are only sent to the server when the parent form submits.
 */
export function ImageUploadField({
  id,
  label,
  value,
  onChange,
  error,
  disabled = false,
}: ImageUploadFieldProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [isCompressing, setIsCompressing] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const previews = React.useMemo(
    () => value.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [value],
  );

  React.useEffect(() => {
    return () => previews.forEach((p) => URL.revokeObjectURL(p.url));
  }, [previews]);

  const remaining = MAX_IMAGES_PER_READING - value.length;

  const handleSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selected.length === 0) return;

    setLocalError(
      selected.length > remaining
        ? `Only ${MAX_IMAGES_PER_READING} photos allowed; extra photos were skipped.`
        : null,
    );

    setIsCompressing(true);
    try {
      const compressed: File[] = [];
      for (const file of selected.slice(0, remaining)) {
        if (!file.type.startsWith("image/")) {
          setLocalError(`${file.name} is not an image.`);
          continue;
        }
        compressed.push(await compressImage(file));
      }
      if (compressed.length > 0) onChange([...value, ...compressed]);
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : "Failed to process photo.");
    } finally {
      setIsCompressing(false);
    }
  };

  const message = error ?? localError;

  return (
    <Field data-invalid={Boolean(message)}>
      <div className="flex items-center justify-between">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <span className="font-mono text-2xs text-muted-foreground">
          {value.length}/{MAX_IMAGES_PER_READING}
        </span>
      </div>

      {previews.length > 0 && (
        <div className="relative px-8">
          <Carousel className="w-full" opts={{ align: "start" }}>
            <CarouselContent>
              {previews.map((preview, idx) => (
                <CarouselItem key={preview.url} className="basis-1/3">
                  <div className="group relative aspect-square overflow-hidden rounded-md border border-border/75 bg-muted/30">
                    <img
                      src={preview.url}
                      alt={`${label} ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon-xs"
                      disabled={disabled}
                      onClick={() => onChange(value.filter((f) => f !== preview.file))}
                      className="absolute top-1 right-1 size-5 rounded-full"
                      aria-label={`Remove photo ${idx + 1}`}
                    >
                      <HugeiconsIcon icon={Cancel01Icon} className="size-3" />
                    </Button>
                    <span className="absolute bottom-1 left-1 rounded bg-background/80 px-1 font-mono text-[10px] text-muted-foreground">
                      {Math.round(preview.file.size / 1024)} KB
                    </span>
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            {previews.length > 3 && (
              <>
                <CarouselPrevious type="button" className="size-6 -left-7" />
                <CarouselNext type="button" className="size-6 -right-7" />
              </>
            )}
          </Carousel>
        </div>
      )}

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={handleSelect}
        disabled={disabled || isCompressing || remaining <= 0}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 w-full gap-1.5 text-xs"
        disabled={disabled || isCompressing || remaining <= 0}
        onClick={() => inputRef.current?.click()}
      >
        {isCompressing ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <HugeiconsIcon icon={ImageAdd01Icon} data-icon="inline-start" />
        )}
        {isCompressing ? "Compressing…" : remaining <= 0 ? "Photo limit reached" : "Add photos"}
      </Button>

      {message ? (
        <FieldError errors={[{ message }]} />
      ) : (
        <FieldDescription>Compressed on your device to 1 MB or less each.</FieldDescription>
      )}
    </Field>
  );
}
