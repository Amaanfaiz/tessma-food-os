import Image from "next/image";
import { isPicture } from "@/lib/pictures";
import { cx } from "./cx";

/** A drawing of a kind of food. Always decorative: the name beside it says what the dish is. Nothing if there is none. */
export function FoodPicture({ picture, className }: { picture: string | null | undefined; className?: string }) {
  if (!isPicture(picture)) return null;
  return <Image src={`/pictures/food/${picture}.svg`} alt="" width={120} height={120} unoptimized className={cx("object-contain", className)} />;
}

/** The drawing on a soft tint of the brand's colour. */
export function PictureTile({ picture, faded = false, className }: { picture: string | null | undefined; faded?: boolean; className?: string }) {
  if (!isPicture(picture)) return null;
  return (
    <div className={cx("flex shrink-0 items-center justify-center rounded-md bg-accent/10", className)}>
      <FoodPicture picture={picture} className={cx("size-4/5", faded && "opacity-40")} />
    </div>
  );
}

/** The drawing on the brand's own colour. The pale circle keeps it clear on any colour. */
export function PictureSpot({ picture, className }: { picture: string | null | undefined; className?: string }) {
  if (!isPicture(picture)) return null;
  return (
    <span className={cx("flex shrink-0 items-center justify-center rounded-full bg-canvas", className)}>
      <FoodPicture picture={picture} className="size-3/4" />
    </span>
  );
}
