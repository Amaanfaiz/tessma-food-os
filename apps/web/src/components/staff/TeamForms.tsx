"use client";

import Link from "next/link";
import { Fragment, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { changePasswordAction, createStaffAction, resetPasswordAction, updateStaffAction, type IssuedState } from "@/app/staff/team-actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormAlert } from "@/components/ui/FormAlert";
import { TextField } from "@/components/ui/TextField";
import type { StaffAccount, StaffRole } from "@/lib/api";
import { initialFormState, type FormState } from "@/lib/forms";

type Kitchen = { id: string; name: string };

/**
 * Next.js keeps pages you leave in the document, hidden, with everything in them. A password must not
 * stay behind like that or come back later, so this starts its content afresh once the page is left.
 */
function ForgetOnLeave({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    clearTimeout(timer.current); // still here: React only ran the effect twice (development)
    return () => {
      timer.current = setTimeout(() => setVisit((n) => n + 1), 0);
    };
  }, []);
  return <Fragment key={visit}>{children}</Fragment>;
}

export function NewStaffForm({ kitchens }: { kitchens: Kitchen[] }) {
  return (
    <ForgetOnLeave>
      <NewStaff kitchens={kitchens} />
    </ForgetOnLeave>
  );
}

function NewStaff({ kitchens }: { kitchens: Kitchen[] }) {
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
      <Access state={state} kitchens={kitchens} />
      <div>
        <Button type="submit" loading={pending} loadingLabel="Creating…">
          Create account
        </Button>
      </div>
    </form>
  );
}

/** `isSelf`: your own account. You can't take away your own admin access, so those fields aren't offered. */
export function EditStaffForm({ staff, kitchens, isSelf }: { staff: StaffAccount; kitchens: Kitchen[]; isSelf: boolean }) {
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
          <Access state={state} kitchens={kitchens} staff={staff} />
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

const ROLES: { role: StaffRole; label: string; description: string }[] = [
  { role: "kitchen", label: "Kitchen", description: "Sees and moves along the orders of their own kitchens." },
  { role: "admin", label: "Admin", description: "Sees every kitchen, and changes menus, locations and staff." },
];

/** Role, and which kitchens. Admins have them all, so then there is nothing to choose. */
function Access({ state, kitchens, staff }: { state: FormState; kitchens: Kitchen[]; staff?: StaffAccount }) {
  const { values: v, fieldErrors: e = {} } = state;
  const [role, setRole] = useState<string>(v?.role || staff?.role || "kitchen");
  const chosen = v ? v.locationIds.split(",") : (staff?.locationIds ?? (kitchens.length === 1 ? [kitchens[0].id] : []));
  return (
    <>
      <fieldset className="flex flex-col gap-1" aria-describedby={e.role ? "role-error" : undefined}>
        <legend className="mb-1 font-semibold text-ink">Role</legend>
        <FieldError id="role-error" message={e.role} />
        {ROLES.map((r) => (
          <label key={r.role} className="flex min-h-11 items-start gap-3 py-1">
            <input
              type="radio"
              name="role"
              value={r.role}
              checked={role === r.role}
              onChange={() => setRole(r.role)}
              className="mt-1 size-5 shrink-0 accent-primary-600"
            />
            <span>
              <span className="font-medium text-ink">{r.label}</span>
              <span className="block text-sm text-ink-muted">{r.description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {role === "kitchen" && (
        <fieldset className="flex flex-col gap-1" aria-describedby={e.locationIds ? "kitchens-error" : undefined}>
          <legend className="mb-1 font-semibold text-ink">Kitchens they can open</legend>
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
