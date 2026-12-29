import { isPhoto } from "@/lib/photos";
import { cx } from "./cx";
import { PictureSpot, PictureTile } from "./FoodPicture";
import { PhotoFill } from "./PhotoFill";

type Look = {
  /** How wide it is shown, so phones load a small file. */
  sizes: string;
  /** For the large photo at the top of a page. */
  preload?: boolean;
  className?: string;
};

/** A dish: its photo, otherwise its drawing, otherwise nothing. Give it a size with `className`. */
export function DishImage({ photo, picture, faded, sizes, className }: { photo: string | null; picture: string | null; faded?: boolean } & Look) {
  if (!isPhoto(photo)) return <PictureTile picture={picture} faded={faded} className={className} />;
  return (
    <div className={cx("relative shrink-0 overflow-hidden rounded-md bg-panel", className)}>
      <PhotoFill photo={photo} sizes={sizes} faded={faded} />
    </div>
  );
}

/** A brand: its photo, otherwise its colour with its drawing. Inside a `BrandTheme`. */
export function BrandImage({ photo, picture, sizes, preload, className }: { photo: string | null; picture: string | null } & Look) {
  return (
    <div className={cx("relative flex items-center justify-center overflow-hidden", isPhoto(photo) ? "bg-panel" : "bg-accent", className)}>
      {isPhoto(photo) ? <PhotoFill photo={photo} sizes={sizes} preload={preload} /> : <PictureSpot picture={picture} className="aspect-square h-3/4 max-h-40" />}
    </div>
  );
}
