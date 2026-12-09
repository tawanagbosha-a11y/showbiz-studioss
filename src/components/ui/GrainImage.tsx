import Image, { type ImageProps } from "next/image";
import { cn } from "@/lib/cn";
import { Badge } from "./Stamp";

/**
 * Image with film grain + blue duotone wash. With no `src` it renders a
 * clearly marked PLACEHOLDER block, so we never ship fake photography.
 */
export function GrainImage({
  src,
  alt,
  ratio = "4/5",
  duotone = true,
  sizes = "(max-width: 640px) 100vw, 50vw",
  className,
  placeholderLabel = "Placeholder image",
  ...rest
}: Partial<Pick<ImageProps, "src">> &
  Omit<ImageProps, "src" | "fill" | "width" | "height"> & {
    ratio?: string;
    duotone?: boolean;
    placeholderLabel?: string;
  }) {
  return (
    <figure className={cn("grain relative overflow-hidden rounded-xs bg-royal", className)} style={{ aspectRatio: ratio }}>
      {src ? (
        <>
          <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" {...rest} />
          {duotone && <div aria-hidden className="absolute inset-0 bg-electric/25 mix-blend-color" />}
        </>
      ) : (
        <div role="img" aria-label={`${placeholderLabel} (to be replaced)`} className="absolute inset-0 grid place-items-center">
          <div aria-hidden className="halftone absolute inset-0" />
          <Badge tone="placeholder" className="relative z-10">{placeholderLabel}</Badge>
        </div>
      )}
    </figure>
  );
}
