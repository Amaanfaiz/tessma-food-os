import { FoodPicture } from "@/components/ui/FoodPicture";
import { PICTURES } from "@/lib/pictures";

/** Which drawing customers see. Dishes of the same kind share one. */
export function PictureField({ value, error, hint }: { value: string | null | undefined; error?: string; hint: string }) {
  return (
    <fieldset aria-describedby={error ? "picture-error picture-hint" : "picture-hint"} className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold text-ink">Picture</legend>
      <p id="picture-hint" className="text-sm text-ink-muted">
        {hint}
      </p>
      {error && (
        <p id="picture-error" className="text-sm font-semibold text-danger-700">
          <span aria-hidden="true">! </span>
          {error}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
        {[["", "No picture"], ...Object.entries(PICTURES)].map(([key, label]) => (
          <label
            key={key}
            className="flex min-h-11 cursor-pointer flex-col items-center justify-end gap-1 rounded-md border border-border-strong bg-surface p-2 text-center text-sm text-ink has-checked:border-primary-600 has-checked:bg-primary-50 has-checked:ring-1 has-checked:ring-primary-600"
          >
            <FoodPicture picture={key} className="size-12" />
            <span className="flex items-center gap-1.5">
              <input type="radio" name="picture" value={key} defaultChecked={(value ?? "") === key} className="size-4 shrink-0 accent-primary-600" />
              {label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
