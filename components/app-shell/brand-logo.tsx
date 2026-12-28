import Image from "next/image";
import { cn } from "@/lib/utils";

/** The Mesto mark, on a light plate in dark mode, where the logo itself would vanish. */
export function BrandLogo({
  size,
  priority = false,
  alt = "Mesto",
  className,
}: {
  /** Width and height in px. */
  size: number;
  /** Load it straight away, for a logo that is part of the first paint. */
  priority?: boolean;
  /** Pass an empty string when the mark sits beside visible brand text. */
  alt?: string;
  className?: string;
}) {
  return (
    <Image
      src="/logo.png"
      alt={alt}
      width={size}
      height={size}
      {...(priority && { loading: "eager", fetchPriority: "high" })}
      className={cn("object-contain dark:bg-paper-sand/90 dark:p-1", className)}
    />
  );
}
