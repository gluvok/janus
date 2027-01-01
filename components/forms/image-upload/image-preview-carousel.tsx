import { useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Carousel, CarouselContent, CarouselItem } from "@/components/ui/carousel";
import { formatNumber } from "@/lib/utils";

/** The picked photos, three to a row, each with its size and a remove button. */
export function ImagePreviewCarousel({
  previews,
  label,
  disabled,
  onRemove,
  focusFallbackId,
}: {
  previews: { file: File; url: string }[];
  label: string;
  disabled: boolean;
  onRemove: (file: File) => void;
  /** Takes the focus once the last photo, and its button, is gone. */
  focusFallbackId: string;
}) {
  const removeButtonsRef = useRef<(HTMLButtonElement | null)[]>([]);

  const remove = (index: number) => {
    const buttons = removeButtonsRef.current;
    const next =
      buttons[index + 1] ?? buttons[index - 1] ?? document.getElementById(focusFallbackId);
    next?.focus();
    onRemove(previews[index].file);
  };

  return (
    <Carousel className="w-full" opts={{ align: "start" }}>
      <CarouselContent>
        {previews.map((preview, idx) => (
          <CarouselItem key={preview.url} className="basis-1/3">
            <div className="group relative aspect-video overflow-hidden rounded-md border border-border/75 bg-muted/30">
              {/* oxlint-disable-next-line nextjs/no-img-element -- blob: object URLs of local files; the image optimizer cannot fetch them */}
              <img
                src={preview.url}
                alt={`${label} ${idx + 1}`}
                width={1600}
                height={900}
                className="size-full object-cover"
              />
              <Button
                ref={(button) => {
                  removeButtonsRef.current[idx] = button;
                }}
                type="button"
                variant="secondary"
                size="icon-xs"
                disabled={disabled}
                onClick={() => remove(idx)}
                className="absolute top-1 right-1 size-5 rounded-full after:absolute after:-inset-2 after:content-['']"
                aria-label={`Remove ${label.toLowerCase()} ${idx + 1}`}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3" aria-hidden="true" />
              </Button>
              <span className="absolute bottom-1 left-1 rounded bg-background/80 px-1 font-mono text-2xs text-foreground tabular-nums">
                {formatNumber(Math.max(1, Math.round(preview.file.size / 1024)))}
                {"\u00A0"}KB
              </span>
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
    </Carousel>
  );
}
