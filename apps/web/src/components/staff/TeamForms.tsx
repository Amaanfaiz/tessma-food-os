"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { changePasswordAction, createStaffAction, resetPasswordAction, updateStaffAction, type IssuedState } from "@/app/staff/team-actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ForgetOnLeave } from "@/components/ui/ForgetOnLeave";
import { FormAlert } from "@/components/ui/FormAlert";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import type { Named, StaffAccount, StaffRole } from "@/lib/api";
import { initialFormState, type FormState } from "@/lib/forms";
import { MANAGED_ROLES, STAFF_ROLES } from "@/lib/staff-roles";

/** `brands`: those that trade there. */
type Kitchen = Named & { brands: Named[] };
/** `isAdmin`: may also make managers and admins. */
type FormProps = { kitchens: Kitchen[]; isAdmin: boolean };

export function NewStaffForm(props: FormProps) {
  return (
    <ForgetOnLeave>
      <NewStaff {...props} />
    </ForgetOnLeave>
  );
}

function NewStaff({ kitchens, isAdmin }: FormProps) {
  const [state, action, pending] = useActionState(createStaffAction, initialFormState as IssuedState);
  if (state.issued) {
    return (
      <div className="flex max-w-xl flex-col gap-5">
        <FormAlert state={state} />
        <TemporaryPassword issued={state.issued} />
        <Link href="/staff/team" className="w-fit font-semibold text-primary-700 underline">
          Back to the team
        </Link>
      </div>
    );
  }
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      <TextField label="Name" name="name" autoComplete="off" required maxLength={120} defaultValue={state.values?.name} error={state.fieldErrors?.name} />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="off"
        hint="They sign in with it. It can’t be changed later."
        required
        maxLength={254}
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <Access state={state} kitchens={kitchens} isAdmin={isAdmin} />
      <div>
        <Button type="submit" loading={pending} loadingLabel="Creating…">
          Create account
        </Button>
      </div>
    </form>
  );
}

/** `isSelf`: your own account. You can't take away your own admin access, so those fields aren't offered. */
export function EditStaffForm({ staff, kitchens, isAdmin, isSelf }: FormProps & { staff: StaffAccount; isSelf: boolean }) {
  const [state, action, pending] = useActionState(updateStaffAction.bind(null, staff.id), initialFormState);
  const v = state.values;
  return (
    <form key={state.attempt} action={action} noValidate className="flex max-w-xl flex-col gap-5">
      <FormAlert state={state} />
      <TextField label="Name" name="name" autoComplete="off" required maxLength={120} defaultValue={v?.name ?? staff.name} error={state.fieldErrors?.name} />
      {isSelf ? (
        <>
          <input type="hidden" name="role" value="admin" />
          <input type="hidden" name="isActive" value="on" />
          <p className="text-ink-muted">This is your account. Only another admin can change your role or switch it off.</p>
        </>
      ) : (
        <>
          <Access state={state} kitchens={kitchens} isAdmin={isAdmin} staff={staff} />
          <Checkbox
            name="isActive"
            label="Active"
            description="Switched off, they are signed out at once and can’t sign in."
            defaultChecked={v ? v.isActive === "on" : staff.isActive}
          />
        </>
      )}
      <div>
        <Button type="submit" loading={pending} loadingLabel="Saving…">
          Save changes
        </Button>
      </div>
    </form>
  );
}

/** Role, and which kitchens. Admins have them all, so then there is nothing to choose. */
function Access({ state, kitchens, isAdmin, staff }: FormProps & { state: FormState; staff?: StaffAccount }) {
  const { values: v, fieldErrors: e = {} } = state;
  const [role, setRole] = useState<string>(v?.role || staff?.role || "kitchen");
  const roles = (Object.keys(STAFF_ROLES) as StaffRole[]).filter((r) => isAdmin || MANAGED_ROLES.includes(r));
  const chosen = v ? v.locationIds.split(",") : (staff?.locationIds ?? (kitchens.length === 1 ? [kitchens[0].id] : []));
  return (
    <>
      <fieldset className="flex flex-col gap-1" aria-describedby={e.role ? "role-error" : undefined}>
        <legend className="mb-1 font-semibold text-ink">Role</legend>
        <FieldError id="role-error" message={e.role} />
        {roles.map((key) => (
          <label key={key} className="flex min-h-11 items-start gap-3 py-1">
            <input
              type="radio"
              name="role"
              value={key}
              checked={role === key}
              onChange={() => setRole(key)}
              className="mt-1 size-5 shrink-0 accent-primary-600"
            />
            <span>
              <span className="font-medium text-ink">{STAFF_ROLES[key].label}</span>
              <span className="block text-sm text-ink-muted">{STAFF_ROLES[key].description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {role === "brand_manager" && <OneBrand state={state} kitchens={kitchens} staff={staff} />}
      {role !== "admin" && role !== "brand_manager" && (
        <fieldset className="flex flex-col gap-1" aria-describedby={e.locationIds ? "kitchens-error" : undefined}>
          <legend className="mb-1 font-semibold text-ink">{role === "driver" ? "Kitchens they deliver for" : role === "manager" ? "Kitchens they run" : "Kitchens they can open"}</legend>
          <FieldError id="kitchens-error" message={e.locationIds} />
          {kitchens.length === 0 && <p className="text-ink-muted">Add a location first.</p>}
          {kitchens.map((k) => (
            <Checkbox key={k.id} name="locationIds" value={k.id} label={k.name} defaultChecked={chosen.includes(k.id)} />
          ))}
        </fieldset>
      )}
    </>
  );
}

/** One kitchen, and one of the brands that trade there. */
function OneBrand({ state: { values: v, fieldErrors: e = {} }, kitchens, staff }: { state: FormState; kitchens: Kitchen[]; staff?: StaffAccount }) {
  const [kitchenId, setKitchenId] = useState(v?.locationIds.split(",")[0] || staff?.locationIds[0] || (kitchens.length === 1 ? kitchens[0].id : ""));
  const kitchen = kitchens.find((k) => k.id === kitchenId);
  return (
    <>
      <SelectField label="Kitchen" name="locationIds" value={kitchenId} onChange={(event) => setKitchenId(event.target.value)} error={e.locationIds}>
        {!kitchen && <option value="">Choose a kitchen</option>}
        {kitchens.map((k) => (
          <option key={k.id} value={k.id}>
            {k.name}
          </option>
        ))}
      </SelectField>
      <SelectField key={kitchenId} label="Brand" name="brandId" defaultValue={v?.brandId || staff?.brand?.id || ""} error={e.brandId}>
        <option value="">{kitchen?.brands.length === 0 ? "No brand trades here yet" : "Choose a brand"}</option>
        {kitchen?.brands.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </SelectField>
    </>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm font-semibold text-danger-700">
      <span aria-hidden="true">! </span>
      {message}
    </p>
  );
}

export function ResetPasswordForm(props: { staffId: string; name: string }) {
  return (
    <ForgetOnLeave>
      <ResetPassword {...props} />
    </ForgetOnLeave>
  );
}

function ResetPassword({ staffId, name }: { staffId: string; name: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction.bind(null, staffId), initialFormState as IssuedState);
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <FormAlert state={state} />
      {state.issued ? (
        <TemporaryPassword issued={state.issued} />
      ) : (
        <>
          <p className="text-ink-muted">
            For a forgotten password. {name} is signed out everywhere and gets a temporary password.
          </p>
          <div>
            <Button type="submit" variant="secondary" loading={pending} loadingLabel="Resetting…">
              Reset password
            </Button>
          </div>
        </>
      )}
    </form>
  );
}

function TemporaryPassword({ issued }: { issued: NonNullable<IssuedState["issued"]> }) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
      <p className="text-ink">
        Give this temporary password to <strong>{issued.name}</strong> ({issued.email}), in person or by phone:
      </p>
      <p className="w-fit select-all rounded-md bg-canvas px-4 py-3 font-mono text-xl font-semibold text-ink">{issued.temporaryPassword}</p>
      <p className="text-sm text-ink-muted">It is shown only now. When they sign in, they choose their own password.</p>
    </div>
  );
}

export function ChangePasswordForm() {
  return (
    <ForgetOnLeave>
      <ChangePassword />
    </ForgetOnLeave>
  );
}

function ChangePassword() {
  const [state, action, pending] = useActionState(changePasswordAction, initialFormState);
  const e = state.fieldErrors ?? {};
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-5">
      <FormAlert state={state} />
      <TextField label="Current password" name="currentPassword" type="password" autoComplete="current-password" required error={e.currentPassword} />
      <TextField label="New password" name="newPassword" type="password" autoComplete="new-password" hint="At least 12 characters." required error={e.newPassword} />
      <TextField label="New password again" name="repeatPassword" type="password" autoComplete="new-password" required error={e.repeatPassword} />
      <Button type="submit" size="lg" fullWidth loading={pending} loadingLabel="Saving…">
        Save password
      </Button>
    </form>
  );
}
