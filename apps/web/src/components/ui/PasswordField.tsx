"use client";

import { useState, type ComponentProps } from "react";
import { TextField } from "./TextField";

type Props = Omit<Extract<ComponentProps<typeof TextField>, { multiline?: false }>, "type" | "trailing" | "className">;

/** A password with a button to check what was typed. Hidden again whenever the form starts afresh. */
export function PasswordField(props: Props) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      type={shown ? "text" : "password"}
      // While it is shown it is ordinary text: keep spelling services and phone keyboards away from it.
      spellCheck={false}
      autoCapitalize="none"
      autoCorrect="off"
      className="min-h-12 pr-20"
      trailing={
        <button type="button" onClick={() => setShown(!shown)} className="min-h-11 rounded-sm px-3 font-semibold text-primary-700 hover:bg-primary-50">
          {shown ? "Hide" : "Show"}{" "}
          <span className="sr-only">password</span>
        </button>
      }
    />
  );
}
