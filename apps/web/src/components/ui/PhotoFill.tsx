"use client"; // next/image needs the loader function in the browser too

import Image, { type ImageLoaderProps } from "next/image";
import { PHOTO_WIDTHS, PHOTOS, type Photo } from "@/lib/photos";
import { cx } from "./cx";

/** The smallest ready-made file that is wide enough. */
const loader = ({ src, width }: ImageLoaderProps) => `/photos/${src}-${PHOTO_WIDTHS.find((w) => w >= width) ?? PHOTO_WIDTHS.at(-1)}.webp`;

/**
 * Fills its box with a photo. Always decorative: the name beside it says what it is.
 * The sizes are files of our own instead of Next.js's image service: that service asks for the photo without
 * the visitor's preview password, so it was refused (ADR 0030).
 */
export function PhotoFill({ photo, sizes, preload, faded }: { photo: Photo; sizes: string; preload?: boolean; faded?: boolean }) {
  return (
    <Image
      loader={loader}
      src={photo}
      alt=""
      fill
      sizes={sizes}
      preload={preload}
      style={{ objectPosition: PHOTOS[photo].focus }}
      className={cx("object-cover", faded && "opacity-40 grayscale")}
    />
  );
}
