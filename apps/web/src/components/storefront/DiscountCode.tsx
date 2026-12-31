"use client";

import Link from "next/link";
import { useEffect, useRef, type FormEvent } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";
import type { PricedBasket } from "@/lib/storefront-types";

/** Type a code, or see and remove the one in use. `discount` is the server's answer; undefined while we wait for it. */
export function DiscountCode({ code, discount, signInHref, onChange }: { code: string; signInHref: string; discount?: PricedBasket["discount"]; onChange: (code: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const acted = useRef(false);
  const waiting = code !== "" && discount === undefined;
  const problem = discount?.problem ?? undefined;
  const applied = Boolean(code && discount && !problem);

  // The button they pressed has gone: move to what replaced it, once we know the answer.
  useEffect(() => {
    if (!acted.current || waiting) return;
    acted.current = false;
    box.current?.querySelector<HTMLElement>(applied ? "button" : "input")?.focus();
  }, [applied, waiting, problem, code]);

  const change = (next: string) => {
    acted.current = true;
    onChange(next);
  };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const typed = String(new FormData(event.currentTarget).get("discountCode") ?? "").trim().toUpperCase();
    if (typed !== code) change(typed);
  }

  return (
    <Card>
      <div ref={box}>
        <p role="status" className="sr-only">
          {waiting ? "Checking the code…" : applied ? `Code ${code} is used.` : (problem ?? "")}
        </p>
        {applied ? (
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 break-words text-ink">
              Code <strong className="font-bold">{code}</strong> is used
            </p>
            <Button variant="remove" onClick={() => change("")}>
              Remove<span className="sr-only"> code {code}</span>
            </Button>
          </div>
        ) : (
          <form key={code} onSubmit={submit} noValidate className="flex flex-col gap-3">
            <TextField
              label="Discount code"
              name="discountCode"
              defaultValue={code}
              error={problem}
              maxLength={20}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="uppercase"
            />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="secondary" loading={waiting} loadingLabel="Checking…">
                Use code
              </Button>
              {discount?.needsAccount && (
                <Link href={signInHref} className={buttonClass()}>
                  Sign in
                </Link>
              )}
              {problem && (
                <Button variant="remove" onClick={() => change("")}>
                  Clear<span className="sr-only"> code</span>
                </Button>
              )}
            </div>
          </form>
        )}
      </div>
    </Card>
  );
}
