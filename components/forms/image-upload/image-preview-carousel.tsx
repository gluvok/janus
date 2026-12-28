import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Carousel, CarouselContent, CarouselItem } from "@/components/ui/carousel";

/** The picked photos, three to a row, each with its size and a remove button. */
export function ImagePreviewCarousel({
  previews,
  label,
  disabled,
  onRemove,
}: {
  previews: { file: File; url: string }[];
  label: string;
  disabled: boolean;
  onRemove: (file: File) => void;
}) {
  return (
    <Carousel className="w-full" opts={{ align: "start" }}>
      <CarouselContent>
        {previews.map((preview, idx) => (
          // By position: every change to the list makes new URLs, and a new key would reload
          // every photo.
          <CarouselItem key={idx} className="basis-1/3">
            <div className="group relative aspect-video overflow-hidden rounded-md border border-border/75 bg-muted/30">
              {/* oxlint-disable-next-line nextjs/no-img-element -- blob: object URLs of local files; the image optimizer cannot fetch them */}
              <img
                src={preview.url}
                alt={`${label} ${idx + 1}`}
                className="size-full object-cover"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon-xs"
                disabled={disabled}
                onClick={() => onRemove(preview.file)}
                className="absolute top-1 right-1 size-5 rounded-full"
                aria-label={`Remove photo ${idx + 1}`}
              >
                <HugeiconsIcon icon={Cancel01Icon} className="size-3" aria-hidden="true" />
              </Button>
              <span className="absolute bottom-1 left-1 rounded bg-background/80 px-1 font-mono text-[10px] text-foreground tabular-nums">
                {Math.round(preview.file.size / 1024)} KB
              </span>
            </div>
          </CarouselItem>
        ))}
      </CarouselContent>
    </Carousel>
  );
}
