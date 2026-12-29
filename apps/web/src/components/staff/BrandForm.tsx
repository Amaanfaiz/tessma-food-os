"use client";

import { useActionState, useState } from "react";
import { saveBrandAction } from "@/app/staff/actions";
import { PhotoField, PictureField } from "@/components/staff/PictureField";
import { Badge } from "@/components/ui/Badge";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import type { Brand, Company } from "@/lib/api";
import { contrastRatio, isHexColor, readableTextOn } from "@/lib/color";
import { initialFormState } from "@/lib/forms";

/** New brand (no `brand`) or edit. The API validates everything again. */
export function BrandForm({ brand, companies }: { brand?: Brand; companies: Company[] }) {
  const [state, action, pending] = useActionState(saveBrandAction.bind(null, brand?.id ?? null), initialFormState);
  const v = state.values;
  const errors = state.fieldErrors ?? {};
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      {!brand && <CompanyField companies={companies} value={v?.companyId} error={errors.companyId} />}
      <TextField label="Name" name="name" required maxLength={120} defaultValue={v?.name ?? brand?.name} error={errors.name} />
      <TextField
        label="Slug"
        name="slug"
        hint="Used in web addresses. Lower-case letters, numbers and hyphens, e.g. bunmob."
        required
        maxLength={60}
        defaultValue={v?.slug ?? brand?.slug}
        error={errors.slug}
      />
      <TextField
        label="Description"
        name="description"
        multiline
        maxLength={500}
        defaultValue={v?.description ?? brand?.description}
        error={errors.description}
      />
      <ColourField initial={v?.primaryColor ?? brand?.primaryColor ?? "#0a665a"} error={errors.primaryColor} />
      <PictureField value={v?.picture ?? brand?.picture} error={errors.picture} hint="Shown beside the brand’s name." />
      <PhotoField value={v?.photo ?? brand?.photo} error={errors.photo} hint="Large, at the top of the brand’s page. The drawing is used when there is none." />
      {brand && (
        <Checkbox
          name="isActive"
          label="Active"
          description="Inactive brands are hidden from customers."
          defaultChecked={v ? v.isActive === "on" : brand.isActive}
        />
      )}
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          {brand ? "Save changes" : "Create brand"}
        </Button>
      </div>
    </form>
  );
}

export function CompanyField({ companies, value, error }: { companies: Company[]; value?: string; error?: string }) {
  if (companies.length === 1) return <input type="hidden" name="companyId" value={companies[0].id} />;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="companyId" className="font-semibold text-ink">
        Company
      </label>
      {error && (
        <p id="companyId-error" className="text-sm font-semibold text-danger-700">
          {error}
        </p>
      )}
      <select
        id="companyId"
        name="companyId"
        defaultValue={value ?? companies[0]?.id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "companyId-error" : undefined}
        className="min-h-11 rounded-md border border-border-strong bg-surface px-3 text-base text-ink"
      >
        {companies.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Colour picker with a live preview, showing the text colour customers will see and its contrast. */
function ColourField({ initial, error }: { initial: string; error?: string }) {
  const [colour, setColour] = useState(initial);
  const valid = isHexColor(colour);
  const ratio = valid ? contrastRatio(colour, readableTextOn(colour)) : null;
  return (
    <div className="flex flex-col gap-3">
      <TextField
        label="Brand colour"
        name="primaryColor"
        hint="Hex colour, e.g. #b3261e. Text on it is set to black or white automatically for readability."
        required
        value={colour}
        onChange={(e) => setColour(e.target.value)}
        error={error}
        className="max-w-40 font-mono"
      />
      {valid && (
        <BrandTheme color={colour} className="flex flex-wrap items-center gap-3">
          <span className="rounded-md bg-accent px-4 py-2 font-semibold text-on-accent">Menu banner</span>
          <Badge tone="accent">New</Badge>
          <span className="text-sm text-ink-muted">Contrast {ratio?.toFixed(2)}:1 (minimum 4.5:1)</span>
        </BrandTheme>
      )}
    </div>
  );
}
