"use client";

import { useActionState } from "react";
import { signInAction } from "@/app/staff/actions";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { PasswordField } from "@/components/ui/PasswordField";
import { TextField } from "@/components/ui/TextField";
import { initialFormState } from "@/lib/forms";

export function SignInForm() {
  const [state, action, pending] = useActionState(signInAction, initialFormState);
  return (
    <form key={state.attempt} action={action} noValidate className="flex flex-col gap-5">
      <FormAlert state={state} />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
        required
        error={state.fieldErrors?.password}
      />
      <Button type="submit" size="lg" fullWidth loading={pending} loadingLabel="Signing in…">
        Sign in
      </Button>
    </form>
  );
}
