"use client";

import { useActionState } from "react";
import { saveLocationAction, setLocationBrandsAction } from "@/app/staff/actions";
import { BrandTheme } from "@/components/ui/BrandTheme";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import type { Brand, Company, Location } from "@/lib/api";
import { initialFormState } from "@/lib/forms";
import { CompanyField } from "./BrandForm";

/** New location (no `location`) or edit. The API validates everything again. */
export function LocationForm({ location, companies }: { location?: Location; companies: Company[] }) {
  const [state, action, pending] = useActionState(saveLocationAction.bind(null, location?.id ?? null), initialFormState);
  const v = state.values;
  const e = state.fieldErrors ?? {};
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      {!location && <CompanyField companies={companies} value={v?.companyId} error={e.companyId} />}
      <TextField label="Name" name="name" required maxLength={120} defaultValue={v?.name ?? location?.name} error={e.name} />
      <TextField
        label="Slug"
        name="slug"
        hint="Used in web addresses, e.g. altrincham."
        required
        maxLength={60}
        defaultValue={v?.slug ?? location?.slug}
        error={e.slug}
      />
      <TextField
        label="Address line 1"
        name="addressLine1"
        autoComplete="address-line1"
        required
        maxLength={160}
        defaultValue={v?.addressLine1 ?? location?.addressLine1}
        error={e.addressLine1}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Town or city"
          name="city"
          autoComplete="address-level2"
          required
          maxLength={80}
          defaultValue={v?.city ?? location?.city}
          error={e.city}
        />
        <TextField
          label="Postcode"
          name="postcode"
          autoComplete="postal-code"
          required
          maxLength={10}
          defaultValue={v?.postcode ?? location?.postcode}
          error={e.postcode}
          className="uppercase"
        />
      </div>
      <TextField
        label="Phone number for customers (optional)"
        name="phone"
        type="tel"
        autoComplete="off"
        hint="Shown to a customer who wants to cancel after you accepted their order."
        maxLength={20}
        defaultValue={v?.phone ?? location?.phone ?? ""}
        error={e.phone}
      />
      <TextField
        label="Time zone"
        name="timeZone"
        hint="Used for opening hours and order times. Usually Europe/London."
        required
        defaultValue={v?.timeZone ?? location?.timeZone ?? "Europe/London"}
        error={e.timeZone}
      />
      {location && (
        <Checkbox
          name="isActive"
          label="Active"
          description="Inactive locations don’t take orders."
          defaultChecked={v ? v.isActive === "on" : location.isActive}
        />
      )}
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          {location ? "Save changes" : "Create location"}
        </Button>
      </div>
    </form>
  );
}

/** Which brands trade from this location (a multi-brand kitchen has several). */
export function LocationBrandsForm({ location, brands }: { location: Location; brands: Brand[] }) {
  const [state, action, pending] = useActionState(setLocationBrandsAction.bind(null, location.id), initialFormState);
  return (
    <form key={state.attempt} action={action} className="flex max-w-xl flex-col gap-4">
      <FormAlert state={state} />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-2 font-semibold text-ink">Brands trading here</legend>
        {brands.map((brand) => (
          <Checkbox
            key={brand.id}
            name="brandIds"
            value={brand.id}
            defaultChecked={location.brandIds.includes(brand.id)}
            label={
              <BrandTheme as="span" color={brand.primaryColor} className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="inline-block size-3 rounded-full bg-accent" />
                {brand.name}
              </BrandTheme>
            }
            description={brand.isActive ? undefined : "Brand is inactive"}
          />
        ))}
      </fieldset>
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save brands
        </Button>
      </div>
    </form>
  );
}
