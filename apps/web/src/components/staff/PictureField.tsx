import type { ReactNode } from "react";
import { DishImage } from "@/components/ui/FoodPhoto";
import { FoodPicture } from "@/components/ui/FoodPicture";
import { PHOTOS } from "@/lib/photos";
import { PICTURES } from "@/lib/pictures";

type Props = { value: string | null | undefined; error?: string; hint: string };

/** Which drawing customers see. Dishes of the same kind share one. */
export function PictureField(props: Props) {
  return (
    <ImageChoice
      {...props}
      name="picture"
      legend="Picture"
      choices={[
        { key: "", label: "No picture" },
        ...Object.entries(PICTURES).map(([key, label]) => ({ key, label, image: <FoodPicture picture={key} className="size-12" /> })),
      ]}
    />
  );
}

/** Which photo customers see instead of the drawing. */
export function PhotoField(props: Props) {
  return (
    <ImageChoice
      {...props}
      name="photo"
      legend="Photo"
      choices={[
        { key: "", label: "No photo" },
        ...Object.entries(PHOTOS).map(([key, { label }]) => ({
          key,
          label,
          image: <DishImage photo={key} picture={null} sizes="96px" className="h-16 w-full" />,
        })),
      ]}
    />
  );
}

function ImageChoice({ name, legend, choices, value, error, hint }: Props & { name: string; legend: string; choices: { key: string; label: string; image?: ReactNode }[] }) {
  return (
    <fieldset aria-describedby={error ? `${name}-error ${name}-hint` : `${name}-hint`} className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold text-ink">{legend}</legend>
      <p id={`${name}-hint`} className="text-sm text-ink-muted">
        {hint}
      </p>
      {error && (
        <p id={`${name}-error`} className="text-sm font-semibold text-danger-700">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
        {choices.map(({ key, label, image }) => (
          <label
            key={key}
            className="flex min-h-11 cursor-pointer flex-col items-center justify-end gap-1 rounded-md border border-border-strong bg-surface p-2 text-center text-sm text-ink has-checked:border-primary-600 has-checked:bg-primary-50 has-checked:ring-1 has-checked:ring-primary-600"
          >
            {image}
            <span className="flex items-center gap-1.5">
              <input type="radio" name={name} value={key} defaultChecked={(value ?? "") === key} className="size-4 shrink-0 accent-primary-600" />
              {label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
