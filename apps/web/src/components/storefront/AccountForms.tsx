"use client";

import { useActionState, type ComponentProps } from "react";
import {
  changeCustomerPasswordAction,
  customerSignInAction,
  deleteAccountAction,
  saveDetailsAction,
  saveOffersAction,
  signUpAction,
} from "@/app/account/actions";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ForgetOnLeave } from "@/components/ui/ForgetOnLeave";
import { FormAlert } from "@/components/ui/FormAlert";
import { PasswordField } from "@/components/ui/PasswordField";
import { SelectField } from "@/components/ui/SelectField";
import { TextField } from "@/components/ui/TextField";
import type { Customer, OfferWording } from "@/lib/customer";
import { initialFormState, type FormState } from "@/lib/forms";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;
type Fields = (state: FormState) => React.ReactNode;

/** Forgotten once the page is left, so nothing typed waits for the next person on a shared device. */
function AccountForm(props: { action: Action; submit: string; busy: string; variant?: ComponentProps<typeof Button>["variant"]; children: Fields }) {
  return (
    <ForgetOnLeave>
      <Inner {...props} />
    </ForgetOnLeave>
  );
}

function Inner({ action, submit, busy, variant, children }: ComponentProps<typeof AccountForm>) {
  const [state, run, pending] = useActionState(action, initialFormState);
  return (
    <form key={state.attempt} action={run} noValidate className="flex flex-col gap-5">
      <FormAlert state={state} />
      {children(state)}
      <Button type="submit" size="lg" variant={variant} fullWidth loading={pending} loadingLabel={busy}>
        {submit}
      </Button>
    </form>
  );
}

/** Never ticked for anyone: only what they ticked themselves, now or before. */
function OfferBoxes({ wording, values, now, phoneHint }: { wording: OfferWording; values?: Record<string, string>; now?: Customer["offers"]; phoneHint?: string }) {
  const { offersEmail, offersSms } = values ?? {};
  return (
    <>
      <input type="hidden" name="offersVersion" value={wording.version} />
      <Checkbox name="offersEmail" value="yes" label={wording.email} defaultChecked={offersEmail === undefined ? now?.email : offersEmail === "yes"} />
      <Checkbox
        name="offersSms"
        value="yes"
        label={wording.sms}
        description={phoneHint}
        defaultChecked={offersSms === undefined ? now?.sms : offersSms === "yes"}
      />
    </>
  );
}

/** Without the wording there are no boxes: nobody agrees to words that aren't there. */
export function SignUpForm({ next, wording }: { next: string; wording: OfferWording | null }) {
  return (
    <AccountForm action={signUpAction} submit="Create account" busy="Creating your account…">
      {({ values, fieldErrors: e }) => (
        <>
          <input type="hidden" name="next" value={next} />
          <TextField label="Name" name="name" autoComplete="name" required maxLength={80} defaultValue={values?.name} error={e?.name} />
          <TextField label="Email" name="email" type="email" autoComplete="username" hint="This is a demo: use a made-up address, like sam@example.com." required defaultValue={values?.email} error={e?.email} />
          <PasswordField label="Password" name="password" autoComplete="new-password" hint="At least 12 characters. Don’t reuse one from another site." required error={e?.password} />
          {wording && (
            <fieldset className="flex flex-col gap-2">
              <legend className="pb-1 font-semibold text-ink">Offers and news (optional)</legend>
              <OfferBoxes wording={wording} values={values} phoneHint="For texts we also need your phone number. You can add it in your account." />
            </fieldset>
          )}
        </>
      )}
    </AccountForm>
  );
}

export function CustomerSignInForm({ next }: { next: string }) {
  return (
    <AccountForm action={customerSignInAction} submit="Sign in" busy="Signing in…">
      {({ values, fieldErrors: e }) => (
        <>
          <input type="hidden" name="next" value={next} />
          <TextField label="Email" name="email" type="email" autoComplete="username" required defaultValue={values?.email} error={e?.email} />
          <PasswordField label="Password" name="password" autoComplete="current-password" required error={e?.password} />
        </>
      )}
    </AccountForm>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function DetailsForm({ customer }: { customer: Customer }) {
  return (
    <AccountForm action={saveDetailsAction} submit="Save details" busy="Saving…">
      {({ values = {}, fieldErrors: e }) => (
        <>
          <TextField label="Name" name="name" autoComplete="name" required maxLength={80} defaultValue={values.name ?? customer.name} error={e?.name} />
          <TextField
            label="Phone number (optional)"
            name="phone"
            type="tel"
            autoComplete="tel"
            hint="Filled in for you at checkout. This is a demo: use 07700 900123."
            maxLength={20}
            defaultValue={values.phone ?? customer.phone ?? ""}
            error={e?.phone}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="font-semibold text-ink">Birthday (optional)</legend>
            <p className="text-sm text-ink-muted">For a birthday offer. We don’t ask for the year.</p>
            <div className="grid grid-cols-2 items-end gap-4">
              <SelectField label="Day" name="birthDay" autoComplete="bday-day" defaultValue={values.birthDay ?? customer.birthday?.day ?? ""} error={e?.birthDay}>
                <option value="">Not given</option>
                {Array.from({ length: 31 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </SelectField>
              <SelectField label="Month" name="birthMonth" autoComplete="bday-month" defaultValue={values.birthMonth ?? customer.birthday?.month ?? ""} error={e?.birthMonth}>
                <option value="">Not given</option>
                {MONTHS.map((month, i) => (
                  <option key={month} value={i + 1}>
                    {month}
                  </option>
                ))}
              </SelectField>
            </div>
          </fieldset>
        </>
      )}
    </AccountForm>
  );
}

export function OffersForm({ customer, wording }: { customer: Customer; wording: OfferWording }) {
  return (
    <AccountForm action={saveOffersAction} submit="Save my choice" busy="Saving…" variant="secondary">
      {({ values }) => <OfferBoxes wording={wording} values={values} now={customer.offers} phoneHint={customer.phone ? undefined : "For texts we also need your phone number. Add it above, under “Your details”."} />}
    </AccountForm>
  );
}

export function CustomerPasswordForm() {
  return (
    <AccountForm action={changeCustomerPasswordAction} submit="Change password" busy="Saving…" variant="secondary">
      {({ fieldErrors: e }) => (
        <>
          <TextField label="Current password" name="currentPassword" type="password" autoComplete="current-password" required error={e?.currentPassword} />
          <TextField label="New password" name="newPassword" type="password" autoComplete="new-password" hint="At least 12 characters." required error={e?.newPassword} />
        </>
      )}
    </AccountForm>
  );
}

export function DeleteAccountForm() {
  return (
    <AccountForm action={deleteAccountAction} submit="Delete my account" busy="Deleting…" variant="danger">
      {({ fieldErrors: e }) => (
        <TextField label="Your password" name="password" type="password" autoComplete="current-password" required error={e?.password} />
      )}
    </AccountForm>
  );
}
